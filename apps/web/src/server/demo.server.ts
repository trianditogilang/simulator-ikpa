import { randomBytes } from "node:crypto";
import {
	type DbClient,
	seedSampleData,
	seedTargetUpdateWindows,
} from "@simulator-ikpa/db";
import {
	auditLogs,
	fiscalYears,
	kppnScopes,
	organizations,
	ruleSets,
	userAccesses,
	users,
} from "@simulator-ikpa/db/schema";
import { and, count, eq, inArray, like, lt, or } from "drizzle-orm";

// Public demo sandbox (DEMO-01, owner decision 2026-12-07): one satker per
// visitor in its own KPPN scope, Operator only, removed after 24 hours.
export const DEMO_SCOPE_CODE = "DEMO";
export const DEMO_KODE_PREFIX = "DEMO-";
export const DEMO_EMAIL_DOMAIN = "@demo.invalid";
export const DEMO_TTL_MS = 24 * 60 * 60 * 1000;
export const DEMO_MAX_ACTIVE = 100;

export function isDemoEmail(email: string): boolean {
	return email.trim().toLowerCase().endsWith(DEMO_EMAIL_DOMAIN);
}

/** Real kode satker is exactly 6 digits, so the prefix cannot collide. */
export function isDemoKode(kode: string): boolean {
	return kode.startsWith(DEMO_KODE_PREFIX);
}

async function demoScopeId(db: DbClient): Promise<string> {
	await db
		.insert(kppnScopes)
		.values({ code: DEMO_SCOPE_CODE, name: "KPPN Demo" })
		.onConflictDoNothing();
	const [scope] = await db
		.select({ id: kppnScopes.id })
		.from(kppnScopes)
		.where(eq(kppnScopes.code, DEMO_SCOPE_CODE));
	return scope.id;
}

export async function countActiveDemoSandboxes(db: DbClient): Promise<number> {
	const [row] = await db
		.select({ n: count() })
		.from(organizations)
		.innerJoin(kppnScopes, eq(kppnScopes.id, organizations.kppnScopeId))
		.where(eq(kppnScopes.code, DEMO_SCOPE_CODE));
	return Number(row?.n ?? 0);
}

export function newDemoIdentity() {
	const suffix = randomBytes(4).toString("hex").toUpperCase();
	return {
		email: `demo-${suffix.toLowerCase()}${DEMO_EMAIL_DOMAIN}`,
		kode: `${DEMO_KODE_PREFIX}${suffix}`,
		name: `Satker Demo ${suffix}`,
	};
}

/**
 * Builds the visitor's satker: DEMO scope, fiscal year 2026, Operator access,
 * and the seed sample transactions. Reminder configs are left out on purpose:
 * a demo account never receives email.
 * ponytail: no transaction; a half-built sandbox is still removed by the
 * hourly cleanup once it is 24 hours old.
 */
export async function buildDemoSatker(
	db: DbClient,
	userId: string,
	identity: { kode: string; name: string },
) {
	const kppnScopeId = await demoScopeId(db);
	const [org] = await db
		.insert(organizations)
		.values({
			kppnScopeId,
			kodeSatker: identity.kode,
			name: identity.name,
			kppnName: "KPPN Demo",
		})
		.returning({ id: organizations.id });
	const [ruleSet] = await db
		.select({ id: ruleSets.id })
		.from(ruleSets)
		.where(and(eq(ruleSets.year, 2026), eq(ruleSets.status, "published")))
		.limit(1);
	if (!ruleSet) throw new Error("Rule set 2026 belum tersedia.");
	const [fy] = await db
		.insert(fiscalYears)
		.values({ orgId: org.id, year: 2026, activeRuleSetId: ruleSet.id })
		.returning({ id: fiscalYears.id });
	await db.insert(userAccesses).values({
		userId,
		accessType: "operator_satker",
		orgId: org.id,
		active: true,
		createdBy: userId,
	});
	await seedTargetUpdateWindows(db, fy.id, userId);
	await seedSampleData(db, { orgId: org.id, fiscalYearId: fy.id, userId });
	return { orgId: org.id };
}

/**
 * Deletes demo satker and demo accounts older than 24 hours. Deleting the
 * organization cascades its fiscal years and all data; deleting the user
 * cascades sessions, accesses, and simulations.
 */
export async function cleanupExpiredDemoSandboxes(
	db: DbClient,
	now = new Date(),
): Promise<{ organizations: number; users: number }> {
	const cutoff = new Date(now.getTime() - DEMO_TTL_MS);
	const demoScope = db
		.select({ id: kppnScopes.id })
		.from(kppnScopes)
		.where(eq(kppnScopes.code, DEMO_SCOPE_CODE));
	const expiredOrgs = and(
		inArray(organizations.kppnScopeId, demoScope),
		lt(organizations.createdAt, cutoff),
	);
	const expiredUsers = and(
		like(users.email, `%${DEMO_EMAIL_DOMAIN}`),
		lt(users.createdAt, cutoff),
	);
	// Audit rows outlive real accounts (migration 0011); demo history is disposable.
	await db.delete(auditLogs).where(
		or(
			inArray(auditLogs.orgId, db.select({ id: organizations.id }).from(organizations).where(expiredOrgs)),
			inArray(auditLogs.actorId, db.select({ id: users.id }).from(users).where(expiredUsers)),
		),
	);
	const orgs = await db
		.delete(organizations)
		.where(expiredOrgs)
		.returning({ id: organizations.id });
	const demoUsers = await db
		.delete(users)
		.where(expiredUsers)
		.returning({ id: users.id });
	return { organizations: orgs.length, users: demoUsers.length };
}
