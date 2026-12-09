import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, inArray } from "drizzle-orm";
import { assertAdminKppnScope } from "@simulator-ikpa/access-control";
import { createDbClient } from "@simulator-ikpa/db";
import { reminderPolicies, ruleSets } from "@simulator-ikpa/db/schema";
import type { RuleSetConfig } from "@simulator-ikpa/ikpa-engine";
import { getAccessResolutionForSession } from "./access.server";
import { getServerAuthSession } from "./auth-session.server";
import {
	createDraft,
	getActiveRuleSet,
	publishRuleSet,
	retireRuleSet,
	updateDraft,
} from "./policy/rule-set.workflow";
import {
	deleteWorkday,
	listWorkdays,
	loadWorkdayCalendar,
	upsertWorkday,
} from "./policy/workday.workflow";
import { POLICY_INDICATOR_LABELS } from "./reminders";
import { failIfProduction } from "./runtime-guards";

function getDatabase() {
	const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
	if (!dbUrl) {
		failIfProduction(true, "Production database is not configured for policy management.");
		return null;
	}
	return createDbClient(dbUrl);
}

export const listAdminRuleSetsFn = createServerFn({ method: "GET" })
	.validator((data?: { year?: number }) => data)
	.handler(async ({ data }) => {
		const auth = await getServerAuthSession();
		const access = await getAccessResolutionForSession(auth);

		assertAdminKppnScope(access);

		const db = getDatabase();
		if (!db) {
			return { ruleSets: [] };
		}

		const rows = await db
			.select()
			.from(ruleSets)
			.where(data?.year ? eq(ruleSets.year, data.year) : undefined)
			.orderBy(desc(ruleSets.createdAt));

		return {
			ruleSets: rows.map((r) => ({
				id: r.id,
				year: r.year,
				version: r.version,
				status: r.status,
				sourceRegulation: r.sourceRegulation,
				changeNotes: r.changeNotes,
				effectiveFrom: r.effectiveFrom.toISOString().slice(0, 10),
				publishedAt: r.publishedAt?.toISOString() ?? null,
				retiredAt: r.retiredAt?.toISOString() ?? null,
				createdAt: r.createdAt.toISOString(),
			})),
		};
	});

async function requireAdminDb() {
	const auth = await getServerAuthSession();
	const access = await getAccessResolutionForSession(auth);
	assertAdminKppnScope(access);
	const db = getDatabase();
	if (!db) throw new Error("Database belum dikonfigurasi.");
	return { db, actorId: access.status === "admin" ? access.userId : "admin" };
}

export const getAdminRuleSetFn = createServerFn({ method: "GET" })
	.validator((data: { ruleSetId: string }) => data)
	.handler(async ({ data }) => {
		const { db } = await requireAdminDb();
		const [row] = await db
			.select()
			.from(ruleSets)
			.where(eq(ruleSets.id, data.ruleSetId))
			.limit(1);
		if (!row) throw new Error("Rule set tidak ditemukan");
		const active = await getActiveRuleSet(db, row.year);
		return {
			ruleSet: {
				id: row.id,
				year: row.year,
				version: row.version,
				status: row.status,
				sourceRegulation: row.sourceRegulation,
				changeNotes: row.changeNotes ?? "",
				effectiveFrom: row.effectiveFrom.toISOString().slice(0, 10),
				publishedAt: row.publishedAt?.toISOString() ?? null,
				configJson: row.configJson as RuleSetConfig,
			},
			active:
				active && active.id !== row.id
					? { version: active.version, configJson: active.configJson as RuleSetConfig }
					: null,
		};
	});

export const createRuleSetDraftFn = createServerFn({ method: "POST" })
	.validator(
		(data: {
			year: number;
			version: string;
			sourceRegulation: string;
			changeNotes: string;
			effectiveFrom: string;
		}) => data,
	)
	.handler(async ({ data }) => {
		const { db, actorId } = await requireAdminDb();
		const result = await createDraft(db, data, { actorId });
		return { success: true, ruleSetId: result.id };
	});

export const updateRuleSetDraftFn = createServerFn({ method: "POST" })
	.validator(
		(data: {
			ruleSetId: string;
			sourceRegulation: string;
			changeNotes: string;
			effectiveFrom: string;
			configJson: unknown;
		}) => data,
	)
	.handler(async ({ data }) => {
		const { db, actorId } = await requireAdminDb();
		const { ruleSetId, ...input } = data;
		await updateDraft(db, ruleSetId, input, { actorId });
		return { success: true };
	});

export const publishRuleSetFn = createServerFn({ method: "POST" })
	.validator((data: { ruleSetId: string }) => data)
	.handler(async ({ data }) => {
		const { db, actorId } = await requireAdminDb();
		const result = await publishRuleSet(db, data.ruleSetId, { actorId });
		return {
			success: true,
			ruleSetId: result.published.id,
			retiredVersions: result.retired.map((r) => r.version),
			fiscalYearsMoved: result.movedCount,
			deliveriesSkipped: result.cancelledCount,
		};
	});

export const retireRuleSetFn = createServerFn({ method: "POST" })
	.validator((data: { ruleSetId: string }) => data)
	.handler(async ({ data }) => {
		const { db, actorId } = await requireAdminDb();
		const result = await retireRuleSet(db, data.ruleSetId, { actorId });
		return { success: true, ruleSetId: result.id };
	});

export const listAdminReminderPoliciesFn = createServerFn({ method: "GET" })
	.validator(() => undefined)
	.handler(async () => {
		const auth = await getServerAuthSession();
		const access = await getAccessResolutionForSession(auth);

		assertAdminKppnScope(access);

		const db = getDatabase();
		if (!db) {
			return { policies: [] };
		}

		const rows = await db.select().from(reminderPolicies);

		return {
			policies: rows.map((p) => {
				const info = POLICY_INDICATOR_LABELS[p.eventType] ?? {
					label: "Indikator IKPA",
					title: p.eventType,
				};
				const schedule = (p.defaultScheduleJson as {
					leadDays?: number[];
				}) ?? {};
				const recipients = Array.isArray(p.requiredRecipientsJson)
					? (p.requiredRecipientsJson as string[])
					: [];
				return {
					id: p.id,
					eventType: p.eventType,
					title: info.title,
					indicatorKey: p.indicatorKey,
					indicatorLabel: info.label,
					category: p.category,
					dayType: p.dayType,
					minLeadDays: p.minLeadDays,
					maxLeadDays: p.maxLeadDays,
					defaultLeadDays: schedule.leadDays ?? [],
					requiredRecipients: recipients,
					allowDisable: p.allowDisable,
					allowRecipientOverride: p.allowRecipientOverride,
					isActive: p.isActive,
				};
			}),
		};
	});

export const listAdminWorkdaysFn = createServerFn({ method: "GET" })
	.validator((data: { year: number }) => data)
	.handler(async ({ data }) => {
		const { db } = await requireAdminDb();
		const [rows, calendar, policies] = await Promise.all([
			listWorkdays(db, data.year),
			loadWorkdayCalendar(db),
			db
				.select({ eventType: reminderPolicies.eventType, formula: reminderPolicies.deadlineFormula })
				.from(reminderPolicies)
				.where(
					and(
						eq(reminderPolicies.isActive, true),
						inArray(reminderPolicies.eventType, ["spm_ls_contract_17d", "output_report_monthly"]),
					),
				),
		]);
		const formulaOf = (eventType: string) =>
			(policies.find((p) => p.eventType === eventType)?.formula ?? null) as
				| { type: string; workdays?: number }
				| null;
		return {
			days: rows.map((r) => ({
				date: r.date,
				isHoliday: r.isHoliday,
				description: r.description ?? "",
				updatedAt: r.updatedAt.toISOString(),
			})),
			calendar,
			invoiceFormula: formulaOf("spm_ls_contract_17d"),
			outputFormula: formulaOf("output_report_monthly"),
		};
	});

export const upsertWorkdayFn = createServerFn({ method: "POST" })
	.validator((data: { date: string; isHoliday: boolean; description: string }) => data)
	.handler(async ({ data }) => {
		const { db, actorId } = await requireAdminDb();
		await upsertWorkday(db, data, { actorId });
		return { success: true };
	});

export const deleteWorkdayFn = createServerFn({ method: "POST" })
	.validator((data: { date: string }) => data)
	.handler(async ({ data }) => {
		const { db, actorId } = await requireAdminDb();
		await deleteWorkday(db, data.date, { actorId });
		return { success: true };
	});
