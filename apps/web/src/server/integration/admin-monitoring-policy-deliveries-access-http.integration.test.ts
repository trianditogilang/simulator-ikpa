import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toJSONAsync } from "seroval";
import {
	grantAdminAccess,
	hardDeleteUser,
	LastAdminRevocationError,
	revokeAccess,
	toggleAccessActive,
} from "@simulator-ikpa/access-control";
import { createDbClient } from "@simulator-ikpa/db";
import {
	auditLogs,
	fiscalYears,
	kppnScopes,
	notificationDeliveries,
	organizations,
	reminderPolicies,
	ruleSets,
	scoreSnapshots,
	simulations,
	userAccesses,
	users,
	workdays,
} from "@simulator-ikpa/db/schema";
import { and, eq, sql } from "drizzle-orm";

const baseUrl = process.env.F13_02_HTTP_URL;
const testDatabaseUrl = process.env.DATABASE_URL;
const configuredOperatorUserId = process.env.F13_02_OPERATOR_USER_ID;
const configuredAdminUserId = process.env.F13_02_ADMIN_USER_ID;
const operatorSessionToken = process.env.F13_02_SESSION_COOKIE;
const adminSessionToken = process.env.F13_02_ADMIN_SESSION_COOKIE;
if (
	!baseUrl ||
	!testDatabaseUrl ||
	!configuredOperatorUserId ||
	!configuredAdminUserId ||
	!operatorSessionToken ||
	!adminSessionToken
) {
	throw new Error(
		"F13-02 Admin HTTP integration requires the isolated database and temporary Operator/Admin sessions.",
	);
}

const db = createDbClient(testDatabaseUrl);
const fixtureTag = randomUUID().replaceAll("-", "").slice(0, 12);
const peerScopeCode = `F13-02-ADM-SCOPE-${fixtureTag}`;
// A valid 6-digit code (owner 2026-11-24), so the scope guard, not the format check, refuses it.
const peerOrgCode = String(700000 + Math.floor(Math.random() * 100000));
const peerOrgName = `F13-02 admin peer ${fixtureTag}`;
const peerKppnName = `F13-02 admin peer KPPN ${fixtureTag}`;
const ownSimulationName = `F13-02 admin own snapshot ${fixtureTag}`;
const peerSimulationName = `F13-02 admin peer snapshot ${fixtureTag}`;
const peerSnapshotMarker = `peer-admin-snapshot-${fixtureTag}`;
const peerDeliveryMarker = `peer-admin-delivery-${fixtureTag}`;
const peerDeliveryEntity = `peer-admin-entity-${fixtureTag}`;
const peerRecipient = `peer-admin-${fixtureTag}@example.invalid`;
const peerDeliveryError = `peer-admin-error-${fixtureTag}`;
const ownDeliveryMarker = `own-admin-delivery-${fixtureTag}`;
const ownDeliveryEntity = `own-admin-entity-${fixtureTag}`;
const ownRecipient = `own-admin-${fixtureTag}@example.invalid`;
const ownDeliveryError = `own-admin-error-${fixtureTag}`;
const peerUserName = `F13-02 peer access user ${fixtureTag}`;
const peerUserEmail = `peer-access-${fixtureTag}@example.invalid`;
const peerAssignmentUserName = `F13-02 peer assignment ${fixtureTag}`;
const peerAssignmentUserEmail = `peer-assignment-${fixtureTag}@example.invalid`;
const ownAssignmentUserName = `F13-02 own assignment ${fixtureTag}`;
const ownAssignmentUserEmail = `own-assignment-${fixtureTag}@example.invalid`;
const policyVersion = `F13-02-${fixtureTag}`;
const newPolicyVersion = `F13-02-${fixtureTag}-b`;
const policySourceMarker = `F13-02 policy source ${fixtureTag}`;
const policyNotesMarker = `F13-02 policy notes ${fixtureTag}`;
const deniedPattern =
	/ditolak|wewenang|unauthorized|forbidden|tidak ditemukan|tidak valid|di luar|scope|hanya admin|akses/i;

let adminUserId = "";
let adminScopeId = "";
let adminOrgId = "";
let adminOrgCode = "";
let adminOrgName = "";
let adminFiscalYearId = "";
let activeRuleSetId = "";
let activeRuleSetVersion = "";
let activeRuleSetConfig: unknown;
let reminderPolicyId = "";
let peerScopeId = "";
let peerOrgId = "";
let peerFiscalYearId = "";
let ownSimulationId = "";
let ownSnapshotId = "";
let peerSimulationId = "";
let peerSnapshotId = "";
let ownDeliveryId = "";
let peerDeliveryId = "";
let peerUserId = "";
let peerAccessId = "";
let peerAssignmentUserId = "";
let ownAssignmentUserId = "";
let ownAssignedAccessId = "";
let draftRuleSetId = "";
let newRuleSetId = "";
let fy2027Id = "";
let sim2027Id = "";
let snap2027Id = "";
let delivery2027Id = "";
const workdayTestYear = 2031;
const acUserIds: string[] = [];
const acAccessIds: string[] = [];

async function findServerFnId(
	sourcePath: string,
	exportName: string,
): Promise<string> {
	const response = await fetch(`${baseUrl}${sourcePath}`);
	if (!response.ok) {
		throw new Error(`Cannot load ${sourcePath}: HTTP ${response.status}`);
	}
	const source = await response.text();
	const start = source.indexOf(`export const ${exportName} =`);
	if (start < 0) throw new Error(`Cannot find ${exportName} in ${sourcePath}`);
	const nextExport = source.indexOf("\nexport const ", start + 1);
	const match = source
		.slice(start, nextExport < 0 ? undefined : nextExport)
		.match(/createClientRpc\("([^"]+)"\)/);
	if (!match?.[1]) {
		throw new Error(`Cannot resolve server function metadata for ${exportName}`);
	}
	return match[1];
}

async function callServerFn(args: {
	id: string;
	method: "GET" | "POST";
	data: unknown;
	authToken?: string;
}): Promise<{ status: number; body: string }> {
	const payload = JSON.stringify(await toJSONAsync({ data: args.data }));
	const headers = new Headers({
		"x-tsr-serverFn": "true",
		// F13-10 CSRF: non-browser callers must claim same-origin.
		"sec-fetch-site": "same-origin",
		accept: "application/json",
		cookie: `${args.authToken ?? operatorSessionToken}`,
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

function expectDenied(
	result: { status: number; body: string },
	forbiddenValues: string[],
) {
	expect(result.status).toBe(200);
	expect(deniedPattern.test(result.body)).toBe(true);
	for (const value of forbiddenValues) {
		expect(result.body.includes(value)).toBe(false);
	}
}

function expectHidden(
	result: { status: number; body: string },
	forbiddenValues: string[],
) {
	expect(result.status).toBe(200);
	expect(deniedPattern.test(result.body)).toBe(false);
	for (const value of forbiddenValues) {
		expect(result.body.includes(value)).toBe(false);
	}
}

function expectBodyContains(body: string, value: string, expected = true) {
	expect(body.includes(value)).toBe(expected);
}

async function expectPeerDeliveryUnchanged() {
	const [delivery] = await db
		.select({
			id: notificationDeliveries.id,
			orgId: notificationDeliveries.orgId,
			status: notificationDeliveries.status,
			attemptCount: notificationDeliveries.attemptCount,
			entityType: notificationDeliveries.entityType,
			payloadJson: notificationDeliveries.payloadJson,
			errorMessage: notificationDeliveries.errorMessage,
		})
		.from(notificationDeliveries)
		.where(eq(notificationDeliveries.id, peerDeliveryId))
		.limit(1);
	expect(delivery).toEqual({
		id: peerDeliveryId,
		orgId: peerOrgId,
		status: "failed",
		attemptCount: 0,
		entityType: peerDeliveryEntity,
		payloadJson: { marker: peerDeliveryMarker, recipient: peerRecipient },
		errorMessage: peerDeliveryError,
	});
}

async function expectPeerAccessUnchanged() {
	const [access] = await db
		.select({
			id: userAccesses.id,
			userId: userAccesses.userId,
			orgId: userAccesses.orgId,
			active: userAccesses.active,
		})
		.from(userAccesses)
		.where(eq(userAccesses.id, peerAccessId))
		.limit(1);
	expect(access).toEqual({
		id: peerAccessId,
		userId: peerUserId,
		orgId: peerOrgId,
		active: true,
	});
}

beforeAll(async () => {
	const [operator] = await db
		.select({ id: users.id, orgId: userAccesses.orgId })
		.from(users)
		.innerJoin(userAccesses, eq(userAccesses.userId, users.id))
		.where(
			and(
				eq(userAccesses.accessType, "operator_satker"),
				eq(userAccesses.active, true),
				eq(users.id, configuredOperatorUserId),
			),
		)
		.limit(1);
	if (!operator?.orgId) {
		throw new Error("Configured operator is not mapped to an organization.");
	}
	const [admin] = await db
		.select({ id: users.id, scopeId: userAccesses.kppnScopeId })
		.from(users)
		.innerJoin(userAccesses, eq(userAccesses.userId, users.id))
		.where(
			and(
				eq(userAccesses.accessType, "admin_kppn"),
				eq(userAccesses.active, true),
				eq(users.id, configuredAdminUserId),
			),
		)
		.limit(1);
	if (!admin?.scopeId) {
		throw new Error("Configured Admin is not mapped to a KPPN scope.");
	}
	adminUserId = admin.id;
	adminScopeId = admin.scopeId;

	const [ownOrg] = await db
		.select({ id: organizations.id, code: organizations.kodeSatker, name: organizations.name })
		.from(organizations)
		.where(
			and(
				eq(organizations.kppnScopeId, adminScopeId),
				sql`not exists (
					select 1 from user_accesses
					where user_accesses.org_id = ${organizations.id}
						and user_accesses.access_type = 'operator_satker'
						and user_accesses.active = true
				)`,
			),
		)
		.limit(1);
	if (!ownOrg) throw new Error("Seeded Admin KPPN organization is missing.");
	adminOrgId = ownOrg.id;
	adminOrgCode = ownOrg.code;
	adminOrgName = ownOrg.name;

	const [fiscalYear] = await db
		.select({ id: fiscalYears.id, activeRuleSetId: fiscalYears.activeRuleSetId })
		.from(fiscalYears)
		.where(and(eq(fiscalYears.orgId, adminOrgId), eq(fiscalYears.year, 2026)))
		.limit(1);
	if (!fiscalYear) throw new Error("Seeded Admin organization fiscal year is missing.");
	adminFiscalYearId = fiscalYear.id;
	activeRuleSetId = fiscalYear.activeRuleSetId;

	const [activeRuleSet] = await db
		.select({ version: ruleSets.version, configJson: ruleSets.configJson })
		.from(ruleSets)
		.where(eq(ruleSets.id, activeRuleSetId))
		.limit(1);
	if (!activeRuleSet) throw new Error("Seeded active rule set is missing.");
	activeRuleSetVersion = activeRuleSet.version;
	activeRuleSetConfig = activeRuleSet.configJson;

	const [policy] = await db
		.select({ id: reminderPolicies.id })
		.from(reminderPolicies)
		.where(
			and(
				eq(reminderPolicies.ruleSetId, activeRuleSetId),
				eq(reminderPolicies.isActive, true),
			),
		)
		.limit(1);
	if (!policy) throw new Error("Seeded active reminder policy is missing.");
	reminderPolicyId = policy.id;

	const [peerScope] = await db
		.insert(kppnScopes)
		.values({ code: peerScopeCode, name: peerKppnName })
		.returning({ id: kppnScopes.id });
	peerScopeId = peerScope.id;
	const [peerOrg] = await db
		.insert(organizations)
		.values({
			kppnScopeId: peerScopeId,
			kodeSatker: peerOrgCode,
			name: peerOrgName,
			kppnName: peerKppnName,
			isBlu: false,
			timezone: "Asia/Jakarta",
		})
		.returning({ id: organizations.id });
	peerOrgId = peerOrg.id;
	const [peerFiscalYear] = await db
		.insert(fiscalYears)
		.values({ orgId: peerOrgId, year: 2026, activeRuleSetId })
		.returning({ id: fiscalYears.id });
	peerFiscalYearId = peerFiscalYear.id;

	const [ownSimulation] = await db
		.insert(simulations)
		.values({
			fiscalYearId: adminFiscalYearId,
			name: ownSimulationName,
			type: "actual",
			targetScore: "92.00",
			createdBy: adminUserId,
		})
		.returning({ id: simulations.id });
	ownSimulationId = ownSimulation.id;
	const [ownSnapshot] = await db
		.insert(scoreSnapshots)
		.values({
			simulationId: ownSimulationId,
			periodEnd: "2026-08-31",
			totalScore: "92.0000",
			breakdownJson: { indicators: [], marker: `own-admin-snapshot-${fixtureTag}` },
			ruleSetVersion: activeRuleSetVersion,
			ruleSetId: activeRuleSetId,
			inputHash: `own-admin-input-${fixtureTag}`,
			createdBy: adminUserId,
		})
		.returning({ id: scoreSnapshots.id });
	ownSnapshotId = ownSnapshot.id;

	const [peerSimulation] = await db
		.insert(simulations)
		.values({
			fiscalYearId: peerFiscalYearId,
			name: peerSimulationName,
			type: "actual",
			targetScore: "71.00",
			createdBy: adminUserId,
		})
		.returning({ id: simulations.id });
	peerSimulationId = peerSimulation.id;
	const [peerSnapshot] = await db
		.insert(scoreSnapshots)
		.values({
			simulationId: peerSimulationId,
			periodEnd: "2026-08-31",
			totalScore: "71.0000",
			breakdownJson: { indicators: [], marker: peerSnapshotMarker },
			ruleSetVersion: activeRuleSetVersion,
			ruleSetId: activeRuleSetId,
			inputHash: `peer-admin-input-${fixtureTag}`,
			createdBy: adminUserId,
		})
		.returning({ id: scoreSnapshots.id });
	peerSnapshotId = peerSnapshot.id;

	const [ownDelivery] = await db
		.insert(notificationDeliveries)
		.values({
			orgId: adminOrgId,
			reminderPolicyId,
			ruleSetVersion: activeRuleSetVersion,
			entityType: ownDeliveryEntity,
			scheduledFor: new Date("2026-09-01T08:00:00.000Z"),
			status: "failed",
			attemptCount: 0,
			idempotencyKey: `f13-02-own-admin-delivery-${fixtureTag}`,
			payloadJson: { marker: ownDeliveryMarker, recipient: ownRecipient },
			errorMessage: ownDeliveryError,
		})
		.returning({ id: notificationDeliveries.id });
	ownDeliveryId = ownDelivery.id;
	const [peerDelivery] = await db
		.insert(notificationDeliveries)
		.values({
			orgId: peerOrgId,
			reminderPolicyId,
			ruleSetVersion: activeRuleSetVersion,
			entityType: peerDeliveryEntity,
			scheduledFor: new Date("2026-09-01T08:00:00.000Z"),
			status: "failed",
			attemptCount: 0,
			idempotencyKey: `f13-02-peer-admin-delivery-${fixtureTag}`,
			payloadJson: { marker: peerDeliveryMarker, recipient: peerRecipient },
			errorMessage: peerDeliveryError,
		})
		.returning({ id: notificationDeliveries.id });
	peerDeliveryId = peerDelivery.id;

	const [peerUser] = await db
		.insert(users)
		.values({
			email: peerUserEmail,
			name: peerUserName,
		})
		.returning({ id: users.id });
	peerUserId = peerUser.id;
	const [peerAccess] = await db
		.insert(userAccesses)
		.values({
			userId: peerUserId,
			accessType: "operator_satker",
			orgId: peerOrgId,
			kppnScopeId: null,
			active: true,
			createdBy: adminUserId,
		})
		.returning({ id: userAccesses.id });
	peerAccessId = peerAccess.id;

	const [peerAssignmentUser] = await db
		.insert(users)
		.values({
			email: peerAssignmentUserEmail,
			name: peerAssignmentUserName,
		})
		.returning({ id: users.id });
	peerAssignmentUserId = peerAssignmentUser.id;
	const [ownAssignmentUser] = await db
		.insert(users)
		.values({
			email: ownAssignmentUserEmail,
			name: ownAssignmentUserName,
		})
		.returning({ id: users.id });
	ownAssignmentUserId = ownAssignmentUser.id;

});

afterAll(async () => {
	await db.delete(workdays).where(eq(workdays.year, workdayTestYear));
	await db
		.delete(auditLogs)
		.where(and(eq(auditLogs.entityType, "workdays"), sql`${auditLogs.afterJson}->>'year' = ${String(workdayTestYear)} or ${auditLogs.beforeJson}->>'year' = ${String(workdayTestYear)}`));
	if (ownAssignedAccessId) {
		await db.delete(userAccesses).where(eq(userAccesses.id, ownAssignedAccessId));
	}
	if (peerAccessId) {
		await db.delete(userAccesses).where(eq(userAccesses.id, peerAccessId));
	}
	for (const accessId of acAccessIds) {
		await db.delete(auditLogs).where(eq(auditLogs.entityId, accessId));
	}
	for (const userId of [peerAssignmentUserId, ownAssignmentUserId, peerUserId, ...acUserIds]) {
		if (userId) {
			await db.delete(userAccesses).where(eq(userAccesses.userId, userId));
			await db.delete(users).where(eq(users.id, userId));
		}
	}
	if (delivery2027Id) await db.delete(notificationDeliveries).where(eq(notificationDeliveries.id, delivery2027Id));
	if (snap2027Id) await db.delete(scoreSnapshots).where(eq(scoreSnapshots.id, snap2027Id));
	if (sim2027Id) await db.delete(simulations).where(eq(simulations.id, sim2027Id));
	if (fy2027Id) await db.delete(fiscalYears).where(eq(fiscalYears.id, fy2027Id));
	for (const ruleSetId of [newRuleSetId, draftRuleSetId]) {
		if (ruleSetId) {
			await db.delete(auditLogs).where(eq(auditLogs.entityId, ruleSetId));
			await db.delete(ruleSets).where(eq(ruleSets.id, ruleSetId));
		}
	}
	if (ownDeliveryId) {
		await db
			.delete(notificationDeliveries)
			.where(eq(notificationDeliveries.id, ownDeliveryId));
	}
	if (peerDeliveryId) {
		await db
			.delete(notificationDeliveries)
			.where(eq(notificationDeliveries.id, peerDeliveryId));
	}
	if (ownSimulationId) await db.delete(simulations).where(eq(simulations.id, ownSimulationId));
	if (peerSimulationId) await db.delete(simulations).where(eq(simulations.id, peerSimulationId));
	if (peerFiscalYearId) await db.delete(fiscalYears).where(eq(fiscalYears.id, peerFiscalYearId));
	if (peerOrgId) await db.delete(organizations).where(eq(organizations.id, peerOrgId));
	if (peerScopeId) await db.delete(kppnScopes).where(eq(kppnScopes.id, peerScopeId));
});

const peerForbiddenValues = () => [
	peerScopeId,
	peerOrgId,
	peerFiscalYearId,
	peerSimulationId,
	peerSnapshotId,
	peerOrgCode,
	peerOrgName,
	peerKppnName,
	peerSnapshotMarker,
	peerDeliveryId,
	peerDeliveryMarker,
	peerDeliveryEntity,
	peerRecipient,
	peerDeliveryError,
	peerUserId,
	peerAccessId,
	peerUserEmail,
	peerUserName,
	peerAssignmentUserEmail,
	peerAssignmentUserName,
];

describe("F13-02 Admin authenticated HTTP boundary", () => {
	it("Admin monitoring reads its scope and rejects a peer scope without leakage", async () => {
		const summaryId = await findServerFnId(
			"/src/server/admin-monitoring.ts",
			"getAdminDashboardSummaryFn",
		);
		const own = await callServerFn({
			id: summaryId,
			method: "GET",
			data: { kppnScopeId: adminScopeId },
			authToken: adminSessionToken,
		});
		expect(own.status).toBe(200);
		expectBodyContains(own.body, adminOrgId);
		expectBodyContains(own.body, adminOrgCode);
		expectBodyContains(own.body, adminOrgName);
		expectBodyContains(own.body, peerOrgId, false);
		expectBodyContains(own.body, peerSnapshotMarker, false);

		const peer = await callServerFn({
			id: summaryId,
			method: "GET",
			data: { kppnScopeId: peerScopeId },
			authToken: adminSessionToken,
		});
		expectDenied(peer, peerForbiddenValues());

		const operator = await callServerFn({
			id: summaryId,
			method: "GET",
			data: { kppnScopeId: adminScopeId },
		});
		expectDenied(operator, peerForbiddenValues());
	});

	it("listAdminOrganizationsFn returns only the Admin scope", async () => {
		const id = await findServerFnId(
			"/src/server/admin-monitoring.ts",
			"listAdminOrganizationsFn",
		);
		const own = await callServerFn({
			id,
			method: "GET",
			data: { kppnScopeId: adminScopeId },
			authToken: adminSessionToken,
		});
		expect(own.status).toBe(200);
		expectBodyContains(own.body, adminOrgId);
		expectBodyContains(own.body, adminOrgCode);
		expectBodyContains(own.body, peerOrgId, false);
		expectBodyContains(own.body, peerOrgName, false);

		const peer = await callServerFn({
			id,
			method: "GET",
			data: { kppnScopeId: peerScopeId },
			authToken: adminSessionToken,
		});
		expectDenied(peer, peerForbiddenValues());
	});

	it("getAdminOrganizationDetailFn reads own details and rejects a peer organization", async () => {
		const id = await findServerFnId(
			"/src/server/admin-monitoring.ts",
			"getAdminOrganizationDetailFn",
		);
		const own = await callServerFn({
			id,
			method: "GET",
			data: { orgId: adminOrgId },
			authToken: adminSessionToken,
		});
		expect(own.status).toBe(200);
		expectBodyContains(own.body, adminOrgId);
		expectBodyContains(own.body, ownSimulationName);
		expectBodyContains(own.body, ownSnapshotId);
		expectBodyContains(own.body, peerOrgId, false);
		expectBodyContains(own.body, peerSnapshotMarker, false);

		const peer = await callServerFn({
			id,
			method: "GET",
			data: { orgId: peerOrgId },
			authToken: adminSessionToken,
		});
		// Peer → organization null (page shows "tidak ditemukan"), never a 500.
		expectHidden(peer, peerForbiddenValues());
	});

	it("listAdminOrgSnapshotsFn reads own snapshots and rejects peer snapshots", async () => {
		const id = await findServerFnId(
			"/src/server/admin-monitoring.ts",
			"listAdminOrgSnapshotsFn",
		);
		const own = await callServerFn({
			id,
			method: "GET",
			data: { orgId: adminOrgId, page: 1, pageSize: 20 },
			authToken: adminSessionToken,
		});
		expect(own.status).toBe(200);
		expectBodyContains(own.body, ownSnapshotId);
		expectBodyContains(own.body, ownSimulationName);
		expectBodyContains(own.body, peerSnapshotId, false);
		expectBodyContains(own.body, peerSimulationName, false);

		const peer = await callServerFn({
			id,
			method: "GET",
			data: { orgId: peerOrgId, page: 1, pageSize: 20 },
			authToken: adminSessionToken,
		});
		expectHidden(peer, peerForbiddenValues());
	});

	it("listAdminRuleSetsFn reads the Admin policy catalog and rejects the Operator", async () => {
		const id = await findServerFnId(
			"/src/server/admin-policy.ts",
			"listAdminRuleSetsFn",
		);
		const own = await callServerFn({
			id,
			method: "GET",
			data: { year: 2026 },
			authToken: adminSessionToken,
		});
		expect(own.status).toBe(200);
		expectBodyContains(own.body, activeRuleSetId);
		expectBodyContains(own.body, activeRuleSetVersion);
		expectDenied(
			await callServerFn({ id, method: "GET", data: { year: 2026 } }),
			peerForbiddenValues(),
		);
	});

	it("listAdminReminderPoliciesFn reads policies for Admin and rejects the Operator", async () => {
		const id = await findServerFnId(
			"/src/server/admin-policy.ts",
			"listAdminReminderPoliciesFn",
		);
		const own = await callServerFn({
			id,
			method: "GET",
			data: undefined,
			authToken: adminSessionToken,
		});
		expect(own.status).toBe(200);
		expectBodyContains(own.body, reminderPolicyId);
		expectDenied(
			await callServerFn({ id, method: "GET", data: undefined }),
			peerForbiddenValues(),
		);
	});

	it("createRuleSetDraftFn accepts a valid config only for Admin", async () => {
		const id = await findServerFnId(
			"/src/server/admin-policy.ts",
			"createRuleSetDraftFn",
		);
		const createData = {
			year: 2027,
			version: policyVersion,
			sourceRegulation: policySourceMarker,
			changeNotes: policyNotesMarker,
			effectiveFrom: "2027-01-01",
			configJson: activeRuleSetConfig,
		};
		const deniedCreate = await callServerFn({
			id,
			method: "POST",
			data: createData,
		});
		expectDenied(deniedCreate, [policyVersion, policySourceMarker, policyNotesMarker, ...peerForbiddenValues()]);
		const [beforeCreate] = await db
			.select({ id: ruleSets.id })
			.from(ruleSets)
			.where(and(eq(ruleSets.year, 2027), eq(ruleSets.version, policyVersion)))
			.limit(1);
		expect(beforeCreate).toBeUndefined();

		const created = await callServerFn({
			id,
			method: "POST",
			data: createData,
			authToken: adminSessionToken,
		});
		expect(created.status).toBe(200);
		expectBodyContains(created.body, "ruleSetId");
		const [draft] = await db
			.select({ id: ruleSets.id, status: ruleSets.status })
			.from(ruleSets)
			.where(and(eq(ruleSets.year, 2027), eq(ruleSets.version, policyVersion)))
			.limit(1);
		expect(draft?.status).toBe("draft");
		draftRuleSetId = draft?.id ?? "";
		expect(draftRuleSetId).not.toBe("");
	});

	it("publishRuleSetFn rejects the Operator and publishes only the Admin draft", async () => {
		if (!draftRuleSetId) throw new Error("Policy draft fixture was not created.");
		const id = await findServerFnId(
			"/src/server/admin-policy.ts",
			"publishRuleSetFn",
		);
		const denied = await callServerFn({
			id,
			method: "POST",
			data: { ruleSetId: draftRuleSetId },
		});
		expectDenied(denied, [draftRuleSetId, policyVersion, policySourceMarker, ...peerForbiddenValues()]);
		const [stillDraft] = await db
			.select({ status: ruleSets.status })
			.from(ruleSets)
			.where(eq(ruleSets.id, draftRuleSetId))
			.limit(1);
		expect(stillDraft?.status).toBe("draft");

		const published = await callServerFn({
			id,
			method: "POST",
			data: { ruleSetId: draftRuleSetId },
			authToken: adminSessionToken,
		});
		expect(published.status).toBe(200);
		expectBodyContains(published.body, draftRuleSetId);
		const [afterPublish] = await db
			.select({ status: ruleSets.status })
			.from(ruleSets)
			.where(eq(ruleSets.id, draftRuleSetId))
			.limit(1);
		expect(afterPublish?.status).toBe("published");
	});

	it("retireRuleSetFn rejects the Operator and refuses to retire the only published version", async () => {
		if (!draftRuleSetId) throw new Error("Policy draft fixture was not created.");
		const id = await findServerFnId(
			"/src/server/admin-policy.ts",
			"retireRuleSetFn",
		);
		const denied = await callServerFn({
			id,
			method: "POST",
			data: { ruleSetId: draftRuleSetId },
		});
		expectDenied(denied, [draftRuleSetId, policyVersion, policySourceMarker, ...peerForbiddenValues()]);

		const refused = await callServerFn({
			id,
			method: "POST",
			data: { ruleSetId: draftRuleSetId },
			authToken: adminSessionToken,
		});
		expect(refused.body).toMatch(/satu-satunya/);
		const [stillPublished] = await db
			.select({ status: ruleSets.status })
			.from(ruleSets)
			.where(eq(ruleSets.id, draftRuleSetId))
			.limit(1);
		expect(stillPublished?.status).toBe("published");
	});

	it("publishing a new version retires the old one, moves fiscal years and keeps snapshots (V2-AC-17/20)", async () => {
		if (!draftRuleSetId) throw new Error("Policy draft fixture was not created.");
		const oldId = draftRuleSetId;
		// A 2027 fiscal year, snapshot and scheduled delivery on the published 2027 version.
		const [fy] = await db
			.insert(fiscalYears)
			.values({ orgId: peerOrgId, year: 2027, activeRuleSetId: oldId })
			.returning({ id: fiscalYears.id });
		fy2027Id = fy.id;
		const [sim] = await db
			.insert(simulations)
			.values({ fiscalYearId: fy2027Id, name: `F13-02 2027 ${fixtureTag}`, type: "actual", targetScore: "90.00", createdBy: adminUserId })
			.returning({ id: simulations.id });
		sim2027Id = sim.id;
		const [snap] = await db
			.insert(scoreSnapshots)
			.values({
				simulationId: sim2027Id,
				periodEnd: "2027-01-31",
				totalScore: "90.0000",
				breakdownJson: { indicators: [] },
				ruleSetVersion: policyVersion,
				ruleSetId: oldId,
				inputHash: `f13-02-2027-${fixtureTag}`,
				createdBy: adminUserId,
			})
			.returning({ id: scoreSnapshots.id });
		snap2027Id = snap.id;
		const [delivery] = await db
			.insert(notificationDeliveries)
			.values({
				orgId: peerOrgId,
				reminderPolicyId,
				ruleSetVersion: policyVersion,
				entityType: `f13-02-2027-${fixtureTag}`,
				scheduledFor: new Date("2027-02-01T08:00:00.000Z"),
				status: "scheduled",
				attemptCount: 0,
				idempotencyKey: `f13-02-2027-delivery-${fixtureTag}`,
				payloadJson: {},
			})
			.returning({ id: notificationDeliveries.id });
		delivery2027Id = delivery.id;

		const createId = await findServerFnId("/src/server/admin-policy.ts", "createRuleSetDraftFn");
		const updateId = await findServerFnId("/src/server/admin-policy.ts", "updateRuleSetDraftFn");
		const getId = await findServerFnId("/src/server/admin-policy.ts", "getAdminRuleSetFn");
		const publishId = await findServerFnId("/src/server/admin-policy.ts", "publishRuleSetFn");

		// New version without a config copies the published 2027 version.
		const created = await callServerFn({
			id: createId,
			method: "POST",
			data: { year: 2027, version: newPolicyVersion, sourceRegulation: policySourceMarker, changeNotes: policyNotesMarker, effectiveFrom: "2027-07-01" },
			authToken: adminSessionToken,
		});
		expect(created.status).toBe(200);
		const [newDraft] = await db
			.select({ id: ruleSets.id, configJson: ruleSets.configJson, effectiveFrom: ruleSets.effectiveFrom })
			.from(ruleSets)
			.where(and(eq(ruleSets.year, 2027), eq(ruleSets.version, newPolicyVersion)))
			.limit(1);
		newRuleSetId = newDraft?.id ?? "";
		expect(newDraft?.configJson).toEqual(activeRuleSetConfig);
		expect(newDraft?.effectiveFrom.toISOString().slice(0, 10)).toBe("2027-07-01");

		const detail = await callServerFn({ id: getId, method: "GET", data: { ruleSetId: newRuleSetId }, authToken: adminSessionToken });
		expect(detail.status).toBe(200);
		expectBodyContains(detail.body, policyVersion);

		const config = activeRuleSetConfig as { weights: Record<string, string> };
		const invalid = { ...config, weights: { ...config.weights, output_achievement: "23" } };
		const updateData = { ruleSetId: newRuleSetId, sourceRegulation: policySourceMarker, changeNotes: policyNotesMarker, effectiveFrom: "2027-07-01" };

		const deniedUpdate = await callServerFn({ id: updateId, method: "POST", data: { ...updateData, configJson: invalid } });
		expectDenied(deniedUpdate, [newRuleSetId, policySourceMarker, ...peerForbiddenValues()]);

		// A half-finished draft (weights 98) can be saved but not published.
		const savedInvalid = await callServerFn({ id: updateId, method: "POST", data: { ...updateData, configJson: invalid }, authToken: adminSessionToken });
		expect(savedInvalid.status).toBe(200);
		const blocked = await callServerFn({ id: publishId, method: "POST", data: { ruleSetId: newRuleSetId }, authToken: adminSessionToken });
		expect(blocked.body).toMatch(/Invariant/);

		const valid = {
			...config,
			weights: { ...config.weights, output_achievement: "30", budget_absorption: "15" },
		};
		const saved = await callServerFn({ id: updateId, method: "POST", data: { ...updateData, configJson: valid }, authToken: adminSessionToken });
		expect(saved.status).toBe(200);
		const published = await callServerFn({ id: publishId, method: "POST", data: { ruleSetId: newRuleSetId }, authToken: adminSessionToken });
		expect(published.status).toBe(200);
		expectBodyContains(published.body, newRuleSetId);

		const statuses = await db
			.select({ id: ruleSets.id, status: ruleSets.status })
			.from(ruleSets)
			.where(eq(ruleSets.year, 2027));
		expect(statuses.find((r) => r.id === oldId)?.status).toBe("retired");
		expect(statuses.find((r) => r.id === newRuleSetId)?.status).toBe("published");

		const [movedFy] = await db
			.select({ activeRuleSetId: fiscalYears.activeRuleSetId })
			.from(fiscalYears)
			.where(eq(fiscalYears.id, fy2027Id));
		expect(movedFy?.activeRuleSetId).toBe(newRuleSetId);
		const [keptSnapshot] = await db
			.select({ ruleSetId: scoreSnapshots.ruleSetId, ruleSetVersion: scoreSnapshots.ruleSetVersion })
			.from(scoreSnapshots)
			.where(eq(scoreSnapshots.id, snap2027Id));
		expect(keptSnapshot).toEqual({ ruleSetId: oldId, ruleSetVersion: policyVersion });
		const [skipped] = await db
			.select({ status: notificationDeliveries.status, errorMessage: notificationDeliveries.errorMessage })
			.from(notificationDeliveries)
			.where(eq(notificationDeliveries.id, delivery2027Id));
		expect(skipped).toEqual({ status: "skipped", errorMessage: "RULE_SET_SUPERSEDED" });

		// The 2026 fixtures are untouched.
		const [fy2026] = await db
			.select({ activeRuleSetId: fiscalYears.activeRuleSetId })
			.from(fiscalYears)
			.where(eq(fiscalYears.id, peerFiscalYearId));
		expect(fy2026?.activeRuleSetId).toBe(activeRuleSetId);
	});

	it("listAdminDeliveriesFn excludes deliveries outside the Admin scope", async () => {
		const id = await findServerFnId(
			"/src/server/admin-deliveries.ts",
			"listAdminDeliveriesFn",
		);
		const own = await callServerFn({
			id,
			method: "GET",
			data: { status: "failed", page: 1, pageSize: 50 },
			authToken: adminSessionToken,
		});
		expect(own.status).toBe(200);
		expectBodyContains(own.body, ownDeliveryId);
		expectBodyContains(own.body, ownDeliveryEntity);
		expectBodyContains(own.body, ownRecipient);
		expectBodyContains(own.body, peerDeliveryId, false);
		expectBodyContains(own.body, peerDeliveryMarker, false);
		expectBodyContains(own.body, peerRecipient, false);
	});

	it("retryAdminDeliveryFn retries own delivery and preserves peer delivery state", async () => {
		const id = await findServerFnId(
			"/src/server/admin-deliveries.ts",
			"retryAdminDeliveryFn",
		);
		const retried = await callServerFn({
			id,
			method: "POST",
			data: { deliveryId: ownDeliveryId },
			authToken: adminSessionToken,
		});
		expect(retried.status).toBe(200);
		expectBodyContains(retried.body, ownDeliveryId);
		expectBodyContains(retried.body, "scheduled");
		const [ownAfterRetry] = await db
			.select({ status: notificationDeliveries.status, attemptCount: notificationDeliveries.attemptCount })
			.from(notificationDeliveries)
			.where(eq(notificationDeliveries.id, ownDeliveryId))
			.limit(1);
		expect(ownAfterRetry).toEqual({ status: "scheduled", attemptCount: 1 });

		const deniedPeer = await callServerFn({
			id,
			method: "POST",
			data: { deliveryId: peerDeliveryId },
			authToken: adminSessionToken,
		});
		expectDenied(deniedPeer, peerForbiddenValues());
		await expectPeerDeliveryUnchanged();
	});

	it("listAdminUserAccessFn exposes only the Admin scope", async () => {
		const id = await findServerFnId(
			"/src/server/admin-access.ts",
			"listAdminUserAccessFn",
		);
		const ownAccess = await callServerFn({
			id,
			method: "GET",
			data: undefined,
			authToken: adminSessionToken,
		});
		expect(ownAccess.status).toBe(200);
		expectBodyContains(ownAccess.body, adminUserId);
		expectBodyContains(ownAccess.body, peerAccessId, false);
		expectBodyContains(ownAccess.body, peerUserEmail, false);
		expectBodyContains(ownAccess.body, peerUserName, false);
		expectDenied(
			await callServerFn({ id, method: "GET", data: undefined }),
			peerForbiddenValues(),
		);
	});

	it("assignUserAccessFn rejects assignment to a peer organization (kode+nama)", async () => {
		const id = await findServerFnId(
			"/src/server/admin-access.ts",
			"assignUserAccessFn",
		);
		const peerAssignment = await callServerFn({
			id,
			method: "POST",
			data: {
				email: peerAssignmentUserEmail,
				name: peerAssignmentUserName,
				accessType: "operator_satker",
				kodeSatker: peerOrgCode,
				satkerName: peerOrgName,
			},
			authToken: adminSessionToken,
		});
		expectDenied(peerAssignment, peerForbiddenValues());
		const peerAssignments = await db
			.select({ id: userAccesses.id })
			.from(userAccesses)
			.where(eq(userAccesses.userId, peerAssignmentUserId));
		expect(peerAssignments).toEqual([]);

		const ownAssignment = await callServerFn({
			id,
			method: "POST",
			data: {
				email: ownAssignmentUserEmail,
				name: ownAssignmentUserName,
				accessType: "operator_satker",
				kodeSatker: adminOrgCode,
				satkerName: adminOrgName,
			},
			authToken: adminSessionToken,
		});
		expect(ownAssignment.status).toBe(200);
		const [assigned] = await db
			.select({ id: userAccesses.id, orgId: userAccesses.orgId, active: userAccesses.active })
			.from(userAccesses)
			.where(eq(userAccesses.userId, ownAssignmentUserId))
			.limit(1);
		expect(assigned?.orgId).toBe(adminOrgId);
		expect(assigned?.active).toBe(true);
		ownAssignedAccessId = assigned?.id ?? "";
	});

	it("hardDeleteUserFn rejects a peer mapping and hard deletes own mapping", async () => {
		if (!ownAssignedAccessId) throw new Error("Own access fixture was not created.");
		const removeId = await findServerFnId(
			"/src/server/admin-access.ts",
			"removeUserAccessFn",
		);
		const hardDeleteId = await findServerFnId(
			"/src/server/admin-access.ts",
			"hardDeleteUserFn",
		);
		const deniedRemove = await callServerFn({
			id: removeId,
			method: "POST",
			data: { accessId: peerAccessId },
			authToken: adminSessionToken,
		});
		expectDenied(deniedRemove, peerForbiddenValues());
		await expectPeerAccessUnchanged();
		const deniedHardDelete = await callServerFn({
			id: hardDeleteId,
			method: "POST",
			data: { userId: peerUserId },
			authToken: adminSessionToken,
		});
		expectDenied(deniedHardDelete, peerForbiddenValues());
		await expectPeerAccessUnchanged();

		const deletedOwn = await callServerFn({
			id: hardDeleteId,
			method: "POST",
			data: { userId: ownAssignmentUserId },
			authToken: adminSessionToken,
		});
		expect(deletedOwn.status).toBe(200);
		const [ownAfterDelete] = await db
			.select({ id: users.id })
			.from(users)
			.where(eq(users.id, ownAssignmentUserId))
			.limit(1);
		expect(ownAfterDelete).toBeUndefined();
		const remainingAccess = await db
			.select({ id: userAccesses.id })
			.from(userAccesses)
			.where(eq(userAccesses.userId, ownAssignmentUserId))
			.limit(1);
		expect(remainingAccess.length).toBe(0);
		ownAssignedAccessId = "";
	});
	it("Admin manages the workday calendar with audit; Operator is denied (UAT-08)", async () => {
		const path = "/src/server/admin-policy.ts";
		const [listId, upsertId, deleteId] = await Promise.all([
			findServerFnId(path, "listAdminWorkdaysFn"),
			findServerFnId(path, "upsertWorkdayFn"),
			findServerFnId(path, "deleteWorkdayFn"),
		]);
		const newYear = `${workdayTestYear}-01-01`;
		const saturday = `${workdayTestYear}-01-04`;
		const monday = `${workdayTestYear}-01-06`;
		const asAdmin = (id: string, method: "GET" | "POST", data: unknown) =>
			callServerFn({ id, method, data, authToken: adminSessionToken });

		expectDenied(await callServerFn({ id: listId, method: "GET", data: { year: workdayTestYear } }), []);
		expectDenied(
			await callServerFn({ id: upsertId, method: "POST", data: { date: newYear, isHoliday: true, description: "x" } }),
			[],
		);
		expectDenied(await callServerFn({ id: deleteId, method: "POST", data: { date: newYear } }), []);

		await asAdmin(upsertId, "POST", { date: newYear, isHoliday: true, description: "Tahun Baru uji" });
		await asAdmin(upsertId, "POST", { date: newYear, isHoliday: true, description: "Tahun Baru Masehi uji" });
		await asAdmin(upsertId, "POST", { date: saturday, isHoliday: false, description: "Sabtu masuk uji" });
		const weekdayRefused = await asAdmin(upsertId, "POST", {
			date: monday,
			isHoliday: false,
			description: "Senin bukan akhir pekan",
		});
		expect(weekdayRefused.body).toMatch(/Sabtu atau Minggu/);

		const rows = await db.select().from(workdays).where(eq(workdays.year, workdayTestYear));
		expect(rows.map((r) => [r.date, r.isHoliday, r.description]).sort()).toEqual([
			[newYear, true, "Tahun Baru Masehi uji"],
			[saturday, false, "Sabtu masuk uji"],
		]);
		const holidayId = rows.find((r) => r.date === newYear)?.id ?? "";
		const upserts = await db
			.select({ beforeJson: auditLogs.beforeJson, afterJson: auditLogs.afterJson })
			.from(auditLogs)
			.where(and(eq(auditLogs.entityId, holidayId), eq(auditLogs.action, "upsert_workday")));
		expect(upserts).toHaveLength(2);
		expect(upserts.some((a) => (a.beforeJson as { description?: string } | null)?.description === "Tahun Baru uji")).toBe(true);

		// The previous year's page carries the next year's holidays: deadlines cross into January.
		const previousYear = await asAdmin(listId, "GET", { year: workdayTestYear - 1 });
		expect(previousYear.status).toBe(200);
		expectBodyContains(previousYear.body, newYear);
		expectBodyContains(previousYear.body, "-mock", false);

		await asAdmin(deleteId, "POST", { date: newYear });
		await asAdmin(deleteId, "POST", { date: saturday });
		const remaining = await db.select().from(workdays).where(eq(workdays.year, workdayTestYear));
		expect(remaining).toHaveLength(0);
		const deletes = await db
			.select({ id: auditLogs.id })
			.from(auditLogs)
			.where(and(eq(auditLogs.entityId, holidayId), eq(auditLogs.action, "delete_workday")));
		expect(deletes).toHaveLength(1);
	});

	it("equal Admins can remove each other but never the last active Admin (V2-AC-07)", async () => {
		const hardDeleteId = await findServerFnId("/src/server/admin-access.ts", "hardDeleteUserFn");
		const [secondAdmin, soleAdmin] = await db
			.insert(users)
			.values([
				{ email: `second-admin-${fixtureTag}@example.invalid`, name: `F13-02 second admin ${fixtureTag}` },
				{ email: `sole-admin-${fixtureTag}@example.invalid`, name: `F13-02 sole admin ${fixtureTag}` },
			])
			.returning({ id: users.id });
		acUserIds.push(secondAdmin.id, soleAdmin.id);
		const meta = { actorUserId: adminUserId };
		const secondAccess = await grantAdminAccess(db, { ...meta, targetUserId: secondAdmin.id, kppnScopeId: adminScopeId });
		const soleAccess = await grantAdminAccess(db, { ...meta, targetUserId: soleAdmin.id, kppnScopeId: peerScopeId });
		acAccessIds.push(secondAccess.id, soleAccess.id);

		// Same scope, same role: the second Admin is a peer of the session Admin.
		expect(secondAccess).toMatchObject({ accessType: "admin_kppn", kppnScopeId: adminScopeId, active: true });
		expect(secondAccess.adminSlot).not.toBeNull();

		// The session Admin cannot delete itself.
		const self = await callServerFn({ id: hardDeleteId, method: "POST", data: { userId: adminUserId }, authToken: adminSessionToken });
		expectBodyContains(self.body, "Tidak dapat menghapus akun sendiri");
		const [stillThere] = await db.select({ id: users.id }).from(users).where(eq(users.id, adminUserId));
		expect(stillThere).toBeDefined();

		// The sole active Admin of a scope is protected on every removal path, against the real database.
		await expect(hardDeleteUser(db, { ...meta, targetUserId: soleAdmin.id })).rejects.toThrow(LastAdminRevocationError);
		await expect(revokeAccess(db, { ...meta, userAccessId: soleAccess.id })).rejects.toThrow(LastAdminRevocationError);
		await expect(toggleAccessActive(db, { ...meta, userAccessId: soleAccess.id, active: false })).rejects.toThrow(
			LastAdminRevocationError,
		);
		const [soleAfter] = await db.select({ active: userAccesses.active }).from(userAccesses).where(eq(userAccesses.id, soleAccess.id));
		expect(soleAfter?.active).toBe(true);

		// An audit row the second Admin wrote must survive its account (FSD butir 24, migration 0011).
		const [ownAudit] = await db
			.insert(auditLogs)
			.values({ actorId: secondAdmin.id, action: "f13_02_actor_probe", entityType: "users", entityId: secondAdmin.id })
			.returning({ id: auditLogs.id });

		// With two active Admins in the scope, one may remove the other through the HTTP boundary.
		const removed = await callServerFn({ id: hardDeleteId, method: "POST", data: { userId: secondAdmin.id }, authToken: adminSessionToken });
		expect(removed.status).toBe(200);
		expectBodyContains(removed.body, "Admin KPPN terakhir", false);
		const [secondAfter] = await db.select({ id: users.id }).from(users).where(eq(users.id, secondAdmin.id));
		expect(secondAfter).toBeUndefined();

		const [deleteAudit] = await db
			.select({ actorId: auditLogs.actorId, beforeJson: auditLogs.beforeJson })
			.from(auditLogs)
			.where(and(eq(auditLogs.entityId, secondAdmin.id), eq(auditLogs.action, "hard_delete_user")));
		expect(deleteAudit?.actorId).toBe(adminUserId);
		const before = deleteAudit?.beforeJson as { email?: string; accesses?: { id: string }[] } | null;
		expect(before?.email).toBe(`second-admin-${fixtureTag}@example.invalid`);
		expect(before?.accesses?.map((a) => a.id)).toContain(secondAccess.id);
		const [probeAfter] = await db.select({ actorId: auditLogs.actorId }).from(auditLogs).where(eq(auditLogs.id, ownAudit.id));
		expect(probeAfter).toEqual({ actorId: null });
	});
});
