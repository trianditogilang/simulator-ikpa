import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toJSONAsync } from "seroval";
import { createDbClient } from "@simulator-ikpa/db";
import {
	auditLogs,
	authSessions,
	budgets,
	fiscalYears,
	kppnScopes,
	organizations,
	userAccesses,
	users,
} from "@simulator-ikpa/db/schema";
import { and, eq, inArray, like, sql } from "drizzle-orm";

// DEMO-01: "Coba Demo" sandbox over real HTTP against the isolated test
// database (run by scripts/run-f13-02-integration.mjs).
const baseUrl = process.env.F13_02_HTTP_URL;
const testDatabaseUrl = process.env.DATABASE_URL;
const operatorUserId = process.env.F13_02_OPERATOR_USER_ID;
const adminSessionToken = process.env.F13_02_ADMIN_SESSION_COOKIE;
const jobSecret = process.env.JOB_SECRET;
if (!baseUrl || !testDatabaseUrl || !operatorUserId || !adminSessionToken || !jobSecret) {
	throw new Error(
		"DEMO-01 integration requires HTTP URL, database URL, operator user ID, admin cookie, and JOB_SECRET.",
	);
}

const db = createDbClient(testDatabaseUrl);
const ip = `198.51.100.${randomInt(1, 255)}`;
const created: Array<{ userId: string; orgId: string }> = [];
let realOrgId = "";
let first: Sandbox;

type Sandbox = { cookie: string; userId: string; orgId: string; kode: string; email: string };

function startDemo(fromIp: string) {
	return fetch(`${baseUrl}/api/auth/demo/start`, {
		method: "POST",
		headers: {
			origin: baseUrl as string,
			"content-type": "application/json",
			"x-forwarded-for": fromIp,
		},
		body: "{}",
	});
}

async function sandboxFrom(response: Response): Promise<Sandbox> {
	expect(response.status).toBe(200);
	const cookie = response.headers
		.getSetCookie()
		.map((c) => c.split(";")[0])
		.find((c) => c.includes("session_token="));
	if (!cookie) throw new Error("Demo start did not set a session cookie.");
	const token = decodeURIComponent(cookie.split("=")[1]).split(".")[0];
	const [row] = await db
		.select({
			userId: authSessions.userId,
			email: users.email,
			orgId: organizations.id,
			kode: organizations.kodeSatker,
		})
		.from(authSessions)
		.innerJoin(users, eq(users.id, authSessions.userId))
		.innerJoin(userAccesses, eq(userAccesses.userId, users.id))
		.innerJoin(organizations, eq(organizations.id, userAccesses.orgId))
		.where(eq(authSessions.token, token));
	if (!row?.orgId) throw new Error("Demo session has no satker.");
	created.push({ userId: row.userId, orgId: row.orgId });
	return { cookie, ...row, orgId: row.orgId, kode: row.kode };
}

async function findServerFnId(sourcePath: string, exportName: string): Promise<string> {
	const response = await fetch(`${baseUrl}${sourcePath}`);
	if (!response.ok) throw new Error(`Cannot load ${sourcePath}: HTTP ${response.status}`);
	const source = await response.text();
	const start = source.indexOf(`export const ${exportName} =`);
	if (start < 0) throw new Error(`Cannot find ${exportName} in ${sourcePath}`);
	const match = source.slice(start, start + 800).match(/createClientRpc\("([^"]+)"\)/);
	if (!match?.[1]) throw new Error(`Cannot resolve server function metadata for ${exportName}`);
	return match[1];
}

async function callServerFn(args: {
	id: string;
	method: "GET" | "POST";
	data: unknown;
	authToken: string;
}): Promise<{ status: number; body: string }> {
	const payload = JSON.stringify(await toJSONAsync({ data: args.data }));
	const headers = new Headers({
		"x-tsr-serverFn": "true",
		// F13-10 CSRF: non-browser callers must claim same-origin.
		"sec-fetch-site": "same-origin",
		accept: "application/json",
		cookie: args.authToken,
	});
	const init: RequestInit = { method: args.method, headers };
	let url = `${baseUrl}/_serverFn/${encodeURIComponent(args.id)}`;
	if (args.method === "GET") {
		url += `?payload=${encodeURIComponent(payload)}`;
	} else {
		headers.set("content-type", "application/json");
		init.body = payload;
	}
	const response = await fetch(url, init);
	return { status: response.status, body: await response.text() };
}

beforeAll(async () => {
	const [access] = await db
		.select({ orgId: userAccesses.orgId })
		.from(userAccesses)
		.where(and(eq(userAccesses.userId, operatorUserId), eq(userAccesses.accessType, "operator_satker")))
		.limit(1);
	realOrgId = access?.orgId ?? "";
	if (!realOrgId) throw new Error("Seeded operator organization is missing.");
	first = await sandboxFrom(await startDemo(ip));
});

afterAll(async () => {
	const orgIds = created.map((c) => c.orgId);
	const userIds = created.map((c) => c.userId);
	if (orgIds.length) await db.delete(organizations).where(inArray(organizations.id, orgIds));
	if (userIds.length) await db.delete(users).where(inArray(users.id, userIds));
	await db.delete(organizations).where(like(organizations.kodeSatker, "DEMO-CAP-%"));
});

describe("DEMO-01 public demo sandbox", () => {
	it("creates an Operator satker with sample data in the DEMO scope", async () => {
		expect(first.kode).toMatch(/^DEMO-[0-9A-F]{8}$/);
		expect(first.email).toMatch(/@demo\.invalid$/);
		const [scope] = await db
			.select({ code: kppnScopes.code })
			.from(organizations)
			.innerJoin(kppnScopes, eq(kppnScopes.id, organizations.kppnScopeId))
			.where(eq(organizations.id, first.orgId));
		expect(scope.code).toBe("DEMO");
		const [sample] = await db
			.select({ n: sql<number>`count(*)` })
			.from(budgets)
			.innerJoin(fiscalYears, eq(fiscalYears.id, budgets.fiscalYearId))
			.where(eq(fiscalYears.orgId, first.orgId));
		expect(Number(sample.n)).toBeGreaterThan(0);

		const page = await fetch(`${baseUrl}/operator/dashboard`, { headers: { cookie: first.cookie } });
		expect(page.status).toBe(200);
		expect(await page.text()).toContain("Mode Demo");
	});

	it("cannot read or change a real satker", async () => {
		const listId = await findServerFnId("/src/server/budget-revisions.ts", "listBudgetsAndRevisionsFn");
		const own = await callServerFn({ id: listId, method: "GET", data: { orgId: first.orgId }, authToken: first.cookie });
		expect(own.status).toBe(200);
		expect(own.body).not.toMatch(/ditolak|wewenang|unauthorized|forbidden/i);

		const peer = await callServerFn({ id: listId, method: "GET", data: { orgId: realOrgId }, authToken: first.cookie });
		expect(peer.body).not.toContain("fiscalYearId");
		expect(peer.body).toMatch(/ditolak|wewenang|unauthorized|forbidden/i);

		const writeId = await findServerFnId("/src/server/budget-revisions.ts", "upsertBudgetFn");
		const write = await callServerFn({
			id: writeId,
			method: "POST",
			data: { orgId: realOrgId, accountCode: "51", amount: "1.00", effectiveAt: "2026-01-01" },
			authToken: first.cookie,
		});
		expect(write.body).toMatch(/ditolak|wewenang|unauthorized|forbidden/i);
	});

	it("opens Reminder Center with an empty delivery log, not mock data (UAT F13-13)", async () => {
		const remindersId = await findServerFnId("/src/server/reminders.ts", "listOperatorRemindersFn");
		const reminders = await callServerFn({
			id: remindersId,
			method: "GET",
			data: { orgId: first.orgId },
			authToken: first.cookie,
		});
		expect(reminders.status).toBe(200);
		// In NODE_ENV=test a failing query silently falls back to mock events and
		// deliveries instead of the production 500, so any "-mock" id is a failure.
		expect(reminders.body).not.toContain("del-mock-");
		expect(reminders.body).not.toMatch(/"[a-z0-9-]+-mock(-\d+)?"/);
		// No fixed prototype events anchored to 2026-09-08 (UAT-15).
		expect(reminders.body).not.toContain("evt-co-realization-aug");
		// Output and GUP events derived from the sandbox's own data via active policies (UAT-15).
		expect(reminders.body).toContain("evt-output-");
		expect(reminders.body).toContain("evt-gup-");
	});

	it("is invisible to the Admin KPPN", async () => {
		const orgsId = await findServerFnId("/src/server/admin-monitoring.ts", "listAdminOrganizationsFn");
		const orgs = await callServerFn({ id: orgsId, method: "GET", data: undefined, authToken: adminSessionToken });
		expect(orgs.status).toBe(200);
		expect(orgs.body).not.toContain(first.kode);

		const accessId = await findServerFnId("/src/server/admin-access.ts", "listAdminUserAccessFn");
		const accesses = await callServerFn({ id: accessId, method: "GET", data: undefined, authToken: adminSessionToken });
		expect(accesses.status).toBe(200);
		expect(accesses.body).not.toContain(first.email);
	});

	it("allows 3 sandboxes per IP per 24 hours", async () => {
		await sandboxFrom(await startDemo(ip));
		await sandboxFrom(await startDemo(ip));
		expect((await startDemo(ip)).status).toBe(429);
	});

	it("refuses new sandboxes when 100 are active", async () => {
		const [scope] = await db.select({ id: kppnScopes.id }).from(kppnScopes).where(eq(kppnScopes.code, "DEMO"));
		const [active] = await db
			.select({ n: sql<number>`count(*)` })
			.from(organizations)
			.where(eq(organizations.kppnScopeId, scope.id));
		const missing = Math.max(0, 100 - Number(active.n));
		if (missing > 0) {
			await db.insert(organizations).values(
				Array.from({ length: missing }, (_, i) => ({
					kppnScopeId: scope.id,
					kodeSatker: `DEMO-CAP-${i}`,
					name: `Demo Cap ${i}`,
					kppnName: "KPPN Demo",
				})),
			);
		}
		const full = await startDemo(`203.0.113.${randomInt(1, 255)}`);
		expect(full.status).toBe(503);
		await db.delete(organizations).where(like(organizations.kodeSatker, "DEMO-CAP-%"));
	});

	it("hourly cleanup removes sandboxes older than 24 hours with all their data", async () => {
		const old = created[0];
		const fresh = created[1];
		const dayAgo = sql`now() - interval '25 hours'`;
		await db.update(organizations).set({ createdAt: dayAgo }).where(eq(organizations.id, old.orgId));
		await db.update(users).set({ createdAt: dayAgo }).where(eq(users.id, old.userId));
		// Audit rows no longer cascade with the account (migration 0011): cleanup removes them.
		const [probe] = await db
			.insert(auditLogs)
			.values({ actorId: old.userId, orgId: old.orgId, action: "demo_probe", entityType: "organizations", entityId: old.orgId })
			.returning({ id: auditLogs.id });

		const unauthorized = await fetch(`${baseUrl}/api/jobs/demo/cleanup`, { method: "POST" });
		expect(unauthorized.status).toBe(401);

		const response = await fetch(`${baseUrl}/api/jobs/demo/cleanup`, {
			method: "POST",
			headers: { authorization: `Bearer ${jobSecret}` },
		});
		expect(response.status).toBe(200);
		const removed = (await response.json()) as { organizations: number; users: number };
		expect(removed.organizations).toBeGreaterThanOrEqual(1);
		expect(removed.users).toBeGreaterThanOrEqual(1);

		const gone = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, old.orgId));
		expect(gone).toHaveLength(0);
		const goneUser = await db.select({ id: users.id }).from(users).where(eq(users.id, old.userId));
		expect(goneUser).toHaveLength(0);
		const goneFy = await db.select({ id: fiscalYears.id }).from(fiscalYears).where(eq(fiscalYears.orgId, old.orgId));
		expect(goneFy).toHaveLength(0);
		const goneAudit = await db.select({ id: auditLogs.id }).from(auditLogs).where(eq(auditLogs.id, probe.id));
		expect(goneAudit).toHaveLength(0);

		const kept = await db.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, fresh.orgId));
		expect(kept).toHaveLength(1);
		const page = await fetch(`${baseUrl}/operator/dashboard`, { headers: { cookie: first.cookie }, redirect: "manual" });
		expect(page.status).not.toBe(200);
	});
});
