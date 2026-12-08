import type { DbClient } from "@simulator-ikpa/db";
import {
	fiscalYears,
	notificationDeliveries,
	ruleSets,
} from "@simulator-ikpa/db/schema";
import {
	ruleSetConfigSchema,
	validateInvariants,
} from "@simulator-ikpa/ikpa-engine";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { writeAudit } from "../audit/write-audit";
import { sendOpsAlert } from "../ops-alert.server";

const isoDate = z.iso.date();

const draftMetaSchema = z.strictObject({
	sourceRegulation: z.string().trim().min(1).max(300),
	changeNotes: z.string().trim().min(1).max(1000),
	effectiveFrom: isoDate,
});

const createDraftSchema = draftMetaSchema.extend({
	year: z.number().int().min(2020).max(2100),
	version: z.string().trim().min(1).max(32),
	// Tanpa konfigurasi, draft menyalin rule set published terbaru tahun itu.
	configJson: z.unknown().optional(),
});

const updateDraftSchema = draftMetaSchema.extend({ configJson: z.unknown() });

function parseConfig(configJson: unknown) {
	const parsed = ruleSetConfigSchema.safeParse(configJson);
	if (!parsed.success)
		throw new Error(
			`Konfigurasi rule set tidak valid: ${parsed.error.issues
				.slice(0, 3)
				.map((i) => `${i.path.join(".")}: ${i.message}`)
				.join("; ")}`,
		);
	return parsed.data;
}

async function getRow(db: DbClient, ruleSetId: string) {
	const [row] = await db
		.select()
		.from(ruleSets)
		.where(eq(ruleSets.id, ruleSetId))
		.limit(1);
	if (!row) throw new Error("Rule set tidak ditemukan");
	return row;
}

export async function getActiveRuleSet(db: DbClient, year: number) {
	const [row] = await db
		.select()
		.from(ruleSets)
		.where(and(eq(ruleSets.year, year), eq(ruleSets.status, "published")))
		.orderBy(desc(ruleSets.effectiveFrom))
		.limit(1);
	return row ?? null;
}

export async function createDraft(
	db: DbClient,
	input: unknown,
	meta: { actorId: string; requestId?: string | null },
) {
	const data = createDraftSchema.parse(input);
	let configJson = data.configJson;
	if (configJson === undefined) {
		const active = await getActiveRuleSet(db, data.year);
		if (!active)
			throw new Error(`Belum ada rule set published tahun ${data.year} untuk disalin.`);
		configJson = active.configJson;
	}
	const config = parseConfig(configJson);

	const [duplicate] = await db
		.select({ id: ruleSets.id })
		.from(ruleSets)
		.where(and(eq(ruleSets.year, data.year), eq(ruleSets.version, data.version)))
		.limit(1);
	if (duplicate)
		throw new Error(`Versi ${data.version} untuk tahun ${data.year} sudah ada.`);

	const [created] = await db
		.insert(ruleSets)
		.values({
			year: data.year,
			version: data.version,
			effectiveFrom: new Date(`${data.effectiveFrom}T00:00:00Z`),
			status: "draft",
			sourceRegulation: data.sourceRegulation,
			changeNotes: data.changeNotes,
			configJson: config as never,
			createdBy: meta.actorId,
		})
		.returning();

	await writeAudit(db, {
		actorId: meta.actorId,
		actorAccessType: "admin_kppn",
		entityType: "rule_sets",
		entityId: created.id,
		action: "create_draft",
		beforeJson: null,
		afterJson: created,
		ruleSetVersion: created.version,
		requestId: meta.requestId ?? null,
	});
	return created;
}

/** Simpan draft: skema wajib valid, invariant (mis. bobot 100) baru ditegakkan saat publish. */
export async function updateDraft(
	db: DbClient,
	ruleSetId: string,
	input: unknown,
	meta: { actorId: string; requestId?: string | null },
) {
	const data = updateDraftSchema.parse(input);
	const config = parseConfig(data.configJson);
	const row = await getRow(db, ruleSetId);
	if (row.status !== "draft") throw new Error("Hanya draft yang dapat diubah");

	const [updated] = await db
		.update(ruleSets)
		.set({
			sourceRegulation: data.sourceRegulation,
			changeNotes: data.changeNotes,
			effectiveFrom: new Date(`${data.effectiveFrom}T00:00:00Z`),
			configJson: config as never,
			updatedAt: new Date(),
		})
		.where(and(eq(ruleSets.id, ruleSetId), eq(ruleSets.status, "draft")))
		.returning();
	if (!updated) throw new Error("Hanya draft yang dapat diubah");

	await writeAudit(db, {
		actorId: meta.actorId,
		actorAccessType: "admin_kppn",
		entityType: "rule_sets",
		entityId: ruleSetId,
		action: "update_draft",
		beforeJson: row,
		afterJson: updated,
		ruleSetVersion: updated.version,
		requestId: meta.requestId ?? null,
	});
	return updated;
}

/**
 * Publish langsung berlaku (keputusan pemilik 2026-12-08): rule set published lain pada tahun
 * yang sama di-retire, seluruh tahun anggaran tahun itu dipindah ke versi baru, dan delivery
 * terjadwal versi lama dilewati (`skipped`). Snapshot lama tetap menunjuk versi asalnya.
 */
export async function publishRuleSet(
	db: DbClient,
	ruleSetId: string,
	meta: { actorId: string; requestId?: string | null },
) {
	const row = await getRow(db, ruleSetId);
	if (row.status !== "draft")
		throw new Error("Hanya draft yang dapat dipublish");
	if (!row.sourceRegulation || !row.changeNotes)
		throw new Error("Sumber regulasi dan catatan perubahan wajib sebelum publish");
	const config = parseConfig(row.configJson);
	const inv = validateInvariants(config);
	if (inv.length) {
		await sendOpsAlert("Publish rule set gagal validasi", [
			`Rule set: ${row.version}`,
			`Pelanggaran invariant: ${inv.length}`,
		]);
		throw new Error(
			`Invariant blocked publish: ${inv.map((i) => i.message).join("; ")}`,
		);
	}

	const result = await db.transaction(async (tx) => {
		const now = new Date();
		const [published] = await tx
			.update(ruleSets)
			.set({ status: "published", publishedAt: now, updatedAt: now })
			.where(and(eq(ruleSets.id, ruleSetId), eq(ruleSets.status, "draft")))
			.returning();
		if (!published) throw new Error("Hanya draft yang dapat dipublish");

		const retired = await tx
			.update(ruleSets)
			.set({ status: "retired", retiredAt: now, updatedAt: now })
			.where(
				and(
					eq(ruleSets.year, row.year),
					eq(ruleSets.status, "published"),
					ne(ruleSets.id, ruleSetId),
				),
			)
			.returning({ id: ruleSets.id, version: ruleSets.version });

		const moved = await tx
			.update(fiscalYears)
			.set({ activeRuleSetId: ruleSetId, updatedAt: now })
			.where(
				and(eq(fiscalYears.year, row.year), ne(fiscalYears.activeRuleSetId, ruleSetId)),
			)
			.returning({ id: fiscalYears.id });

		const cancelled =
			retired.length === 0
				? []
				: await tx
						.update(notificationDeliveries)
						.set({ status: "skipped", errorMessage: "RULE_SET_SUPERSEDED", updatedAt: now })
						.where(
							and(
								eq(notificationDeliveries.status, "scheduled"),
								inArray(
									notificationDeliveries.ruleSetVersion,
									retired.map((r) => r.version),
								),
							),
						)
						.returning({ id: notificationDeliveries.id });

		return { published, retired, movedCount: moved.length, cancelledCount: cancelled.length };
	});

	await writeAudit(db, {
		actorId: meta.actorId,
		actorAccessType: "admin_kppn",
		entityType: "rule_sets",
		entityId: ruleSetId,
		action: "publish_rule_set",
		beforeJson: row,
		afterJson: {
			...result.published,
			retiredVersions: result.retired.map((r) => r.version),
			fiscalYearsMoved: result.movedCount,
			deliveriesCancelled: result.cancelledCount,
		},
		ruleSetVersion: result.published.version,
		requestId: meta.requestId ?? null,
	});

	return result;
}

export async function retireRuleSet(
	db: DbClient,
	ruleSetId: string,
	meta: { actorId: string; requestId?: string | null },
) {
	const row = await getRow(db, ruleSetId);
	if (row.status !== "published")
		throw new Error("Hanya published yang dapat di-retire");
	const [otherPublished] = await db
		.select({ id: ruleSets.id })
		.from(ruleSets)
		.where(
			and(
				eq(ruleSets.year, row.year),
				eq(ruleSets.status, "published"),
				ne(ruleSets.id, ruleSetId),
			),
		)
		.limit(1);
	if (!otherPublished)
		throw new Error(
			"Rule set ini satu-satunya yang aktif untuk tahunnya. Publish versi baru untuk menggantikannya.",
		);
	const [retired] = await db
		.update(ruleSets)
		.set({ status: "retired", retiredAt: new Date(), updatedAt: new Date() })
		.where(eq(ruleSets.id, ruleSetId))
		.returning();
	await writeAudit(db, {
		actorId: meta.actorId,
		actorAccessType: "admin_kppn",
		entityType: "rule_sets",
		entityId: ruleSetId,
		action: "retire_rule_set",
		beforeJson: row,
		afterJson: retired,
		ruleSetVersion: retired.version,
		requestId: meta.requestId ?? null,
	});
	return retired;
}

export async function diffRuleSets(db: DbClient, aId: string, bId: string) {
	const [a] = await db
		.select()
		.from(ruleSets)
		.where(eq(ruleSets.id, aId))
		.limit(1);
	const [b] = await db
		.select()
		.from(ruleSets)
		.where(eq(ruleSets.id, bId))
		.limit(1);
	if (!a || !b) throw new Error("Rule set tidak ditemukan");
	const aCfg = a.configJson as Record<string, unknown>;
	const bCfg = b.configJson as Record<string, unknown>;
	const diff: Record<string, { from: unknown; to: unknown }> = {};
	for (const k of new Set([...Object.keys(aCfg), ...Object.keys(bCfg)])) {
		if (JSON.stringify(aCfg[k]) !== JSON.stringify(bCfg[k])) {
			diff[k] = { from: aCfg[k], to: bCfg[k] };
		}
	}
	return {
		a: { id: a.id, version: a.version },
		b: { id: b.id, version: b.version },
		diff,
	};
}

export async function listRuleSets(db: DbClient, year?: number) {
	if (year) return db.select().from(ruleSets).where(eq(ruleSets.year, year));
	return db.select().from(ruleSets);
}
