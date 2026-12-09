import type { DbClient } from "@simulator-ikpa/db";
import { workdays } from "@simulator-ikpa/db/schema";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { writeAudit } from "../audit/write-audit";

/**
 * Seluruh kalender lintas tahun: tenggat Desember bisa jatuh di Januari (UAT-08).
 * ponytail: memuat semua tahun karena tabel kecil (~25 baris/tahun); saring per tahun bila membesar.
 */
export async function loadWorkdayCalendar(db: DbClient) {
	const rows = await db
		.select({ date: workdays.date, isHoliday: workdays.isHoliday })
		.from(workdays);
	return {
		holidays: rows.filter((r) => r.isHoliday).map((r) => r.date),
		workdays: rows.filter((r) => !r.isHoliday).map((r) => r.date),
	};
}

export async function listWorkdays(db: DbClient, year: number) {
	return db
		.select({
			date: workdays.date,
			isHoliday: workdays.isHoliday,
			description: workdays.description,
			updatedAt: workdays.updatedAt,
		})
		.from(workdays)
		.where(eq(workdays.year, year))
		.orderBy(asc(workdays.date));
}

function isWeekend(date: string) {
	const day = new Date(`${date}T00:00:00Z`).getUTCDay();
	return day === 0 || day === 6;
}

const upsertSchema = z.strictObject({
	date: z.iso.date(),
	isHoliday: z.boolean(),
	description: z.string().trim().min(1, "Keterangan wajib diisi.").max(200),
});

type Meta = { actorId: string; requestId?: string | null };

export async function upsertWorkday(db: DbClient, input: unknown, meta: Meta) {
	const data = upsertSchema.parse(input);
	if (!data.isHoliday && !isWeekend(data.date))
		throw new Error("Hari kerja khusus hanya untuk Sabtu atau Minggu.");
	const year = Number(data.date.slice(0, 4));

	const [before] = await db
		.select()
		.from(workdays)
		.where(and(eq(workdays.year, year), eq(workdays.date, data.date)))
		.limit(1);
	const [after] = await db
		.insert(workdays)
		.values({ year, ...data, createdBy: meta.actorId })
		.onConflictDoUpdate({
			target: [workdays.year, workdays.date],
			set: { isHoliday: data.isHoliday, description: data.description, updatedAt: new Date() },
		})
		.returning();

	await writeAudit(db, {
		actorId: meta.actorId,
		actorAccessType: "admin_kppn",
		entityType: "workdays",
		entityId: after.id,
		action: "upsert_workday",
		beforeJson: before ?? null,
		afterJson: after,
		requestId: meta.requestId ?? null,
	});
	return after;
}

export async function deleteWorkday(db: DbClient, date: string, meta: Meta) {
	const day = z.iso.date().parse(date);
	const [removed] = await db
		.delete(workdays)
		.where(and(eq(workdays.year, Number(day.slice(0, 4))), eq(workdays.date, day)))
		.returning();
	if (!removed) throw new Error("Tanggal tidak ditemukan di kalender.");

	await writeAudit(db, {
		actorId: meta.actorId,
		actorAccessType: "admin_kppn",
		entityType: "workdays",
		entityId: removed.id,
		action: "delete_workday",
		beforeJson: removed,
		requestId: meta.requestId ?? null,
	});
	return removed;
}
