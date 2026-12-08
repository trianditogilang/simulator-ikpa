import type { DbClient } from "@simulator-ikpa/db";
import {
	contracts,
	outputReports,
	reminderPolicies,
	spmLs,
	upTupTransactions,
	workdays,
} from "@simulator-ikpa/db/schema";
import {
	addWorkdays,
	countWorkdays,
	type DeadlineFormula,
	evaluateDeadline,
	type WorkdayCalendar,
} from "@simulator-ikpa/policy-reminder";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { failIfProduction } from "../runtime-guards";

export interface ActiveReminderEvent {
	id: string;
	indicatorKey: string;
	indicatorLabel: string;
	eventType: string;
	eventTitle: string;
	entityType: string;
	entityNumber: string;
	entityDetail?: string;
	baseDateLabel: string;
	baseDate: string;
	deadlineDate: string;
	daysRemaining: number;
	dayType: "workday" | "calendar_day" | "schedule";
	status: "safe" | "warning" | "urgent" | "overdue" | "completed";
	statusLabel: string;
	nextMilestone: string;
	nextScheduledTime: string;
	recipients: string[];
	actionUrl: string;
	notes?: string;
}

export interface ReminderRecipientItem {
	id: string;
	name: string;
	email: string;
	role: string;
	isSystemUser: boolean;
	isVerified: boolean;
	allocatedPolicies: string[];
	status: "active" | "custom";
}

export interface ReminderDeliveryLogItem {
	id: string;
	indicatorLabel: string;
	eventType: string;
	eventTitle: string;
	entityNumber: string;
	recipientName: string;
	recipientEmail: string;
	channel: "email" | "in_app";
	scheduledFor: string;
	sentAt?: string | null;
	status:
		| "pending_provider"
		| "scheduled"
		| "queued"
		| "sent"
		| "failed"
		| "skipped"
		| "missed"
		| "cancelled";
	statusLabel: string;
	attemptCount: number;
	idempotencyKey: string;
	errorMessage?: string | null;
	payloadJson?: Record<string, string | number | boolean | null>;
}

const DEFAULT_CALENDAR: WorkdayCalendar = {
	holidays: [
		"2026-01-01",
		"2026-01-16",
		"2026-02-17",
		"2026-03-20",
		"2026-03-21",
		"2026-04-03",
		"2026-04-05",
		"2026-05-01",
		"2026-05-14",
		"2026-05-27",
		"2026-05-31",
		"2026-06-01",
		"2026-06-16",
		"2026-08-17",
		"2026-08-25",
		"2026-12-25",
	],
	workdays: [],
};

export async function getWorkdayCalendar(
	db: DbClient,
	year = 2026,
): Promise<WorkdayCalendar> {
	try {
		const rows = await db
			.select()
			.from(workdays)
			.where(eq(workdays.year, year));
		const holidays = rows.filter((r) => r.isHoliday).map((r) => r.date);
		const customWorkdays = rows.filter((r) => !r.isHoliday).map((r) => r.date);
		return {
			holidays: holidays.length > 0 ? holidays : DEFAULT_CALENDAR.holidays,
			workdays: customWorkdays,
		};
	} catch {
		return DEFAULT_CALENDAR;
	}
}

/** Today's date in WIB as YYYY-MM-DD. */
export function todayWibIso(now = new Date()): string {
	return now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

/** Bulan pelaporan terakhir yang sudah berakhir per `todayIso`. */
export function previousMonth(todayIso: string): { year: number; month: number } {
	const year = Number(todayIso.slice(0, 4));
	const month = Number(todayIso.slice(5, 7)) - 1;
	return month === 0 ? { year: year - 1, month: 12 } : { year, month };
}

function calendarDaysBetween(from: string, to: string): number {
	return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

function formatIdDate(iso: string): string {
	return new Date(`${iso}T00:00:00Z`).toLocaleDateString("id-ID", {
		day: "2-digit",
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	});
}

/** Sisa waktu menuju deadline: hari kerja (H-5/H-2) atau hari kalender (H-7/H-3). */
function countdown(
	today: string,
	deadline: string,
	dayType: "workday" | "calendar_day",
	calendar: WorkdayCalendar,
): Pick<ActiveReminderEvent, "daysRemaining" | "status" | "statusLabel" | "nextMilestone"> {
	const unit = dayType === "workday" ? "Hari Kerja" : "Hari Kalender";
	const [warnAt, urgentAt] = dayType === "workday" ? [5, 2] : [7, 3];
	const signed =
		dayType === "workday"
			? today > deadline
				? -countWorkdays(deadline, today, calendar)
				: countWorkdays(today, deadline, calendar)
			: calendarDaysBetween(today, deadline);
	if (signed < 0 || (signed === 0 && today > deadline))
		return {
			daysRemaining: signed,
			status: "overdue",
			statusLabel: `Lewat Batas ${formatIdDate(deadline)}`,
			nextMilestone: "Eskalasi Terlambat",
		};
	if (signed === 0)
		return { daysRemaining: 0, status: "urgent", statusLabel: "H-0 Batas Hari Ini", nextMilestone: `H-0 ${unit}` };
	if (signed <= urgentAt)
		return { daysRemaining: signed, status: "urgent", statusLabel: `H-${signed} ${unit} (Mendesak)`, nextMilestone: `H-0 ${unit}` };
	if (signed <= warnAt)
		return { daysRemaining: signed, status: "warning", statusLabel: `H-${signed} ${unit} (Perhatian)`, nextMilestone: `H-${urgentAt} ${unit}` };
	return { daysRemaining: signed, status: "safe", statusLabel: `Aman (H-${signed} ${unit})`, nextMilestone: `H-${warnAt} ${unit}` };
}

/**
 * Event pelaporan Capaian Output untuk bulan `month`, deadline dari formula policy aktif.
 * Selesai bila ada laporan dan seluruhnya terkonfirmasi.
 */
export function buildOutputReportEvent(
	formula: DeadlineFormula,
	year: number,
	month: number,
	reports: Array<{ reportedAt: Date | string | null; confirmed: boolean }>,
	today: string,
	calendar: WorkdayCalendar,
): ActiveReminderEvent {
	const deadline = evaluateDeadline(formula, { year, month }, calendar);
	const monthEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
	const monthName = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("id-ID", {
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	});
	const unconfirmed = reports.filter((r) => !r.confirmed).length;
	const done = reports.length > 0 && unconfirmed === 0;
	const late = reports.filter(
		(r) =>
			r.reportedAt &&
			new Date(r.reportedAt).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }) >
				deadline,
	).length;
	const state = done
		? {
				daysRemaining: 0,
				status: "completed" as const,
				statusLabel:
					late === 0
						? `Terkonfirmasi (${reports.length} RO)`
						: `Terkonfirmasi, ${late} RO Lewat Batas`,
				nextMilestone: "-",
			}
		: countdown(today, deadline, "workday", calendar);

	return {
		id: `evt-output-${year}-${String(month).padStart(2, "0")}`,
		indicatorKey: "output_achievement",
		indicatorLabel: "Capaian Output",
		eventType: "output_report_monthly",
		eventTitle: "Pelaporan & Konfirmasi Capaian Output",
		entityType: "output_report",
		entityNumber: `Capaian Output Bulan ${monthName}`,
		entityDetail:
			reports.length === 0
				? `Belum ada laporan RO • Batas ${formatIdDate(deadline)}`
				: `${reports.length} RO, ${unconfirmed} belum terkonfirmasi • Batas ${formatIdDate(deadline)}`,
		baseDateLabel: "Akhir Bulan Pelaporan",
		baseDate: monthEnd,
		deadlineDate: deadline,
		dayType: "workday",
		...state,
		nextScheduledTime: done ? "Laporan Terkonfirmasi" : `${deadline} 08:00 WIB`,
		recipients: ["Operator Satker", "PPK Satker"],
		actionUrl: "/operator/data/output-achievement",
		notes: formula.description,
	};
}

/**
 * Event revolving GUP (sejak SP2D UP/GUP/GUP nihil terakhir) dan pertanggungjawaban TUP
 * (sejak SP2D TUP terakhir yang belum di-PTUP/setor), deadline dari formula policy aktif.
 */
export function buildRevolvingEvents(
	formula: DeadlineFormula,
	rows: Array<{ type: string; sp2dAt: string }>,
	today: string,
	calendar: WorkdayCalendar,
): ActiveReminderEvent[] {
	const latest = (types: string[]) =>
		rows
			.filter((r) => types.includes(r.type))
			.map((r) => r.sp2dAt)
			.sort()
			.at(-1);
	const events: ActiveReminderEvent[] = [];
	const make = (
		kind: "gup" | "ptup",
		base: string,
		title: string,
		entity: string,
		baseLabel: string,
	): ActiveReminderEvent => {
		const deadline = evaluateDeadline(
			formula,
			{ year: Number(base.slice(0, 4)), referenceDate: base },
			calendar,
		);
		return {
			id: `evt-${kind}-${base}`,
			indicatorKey: "up_tup",
			indicatorLabel: "Pengelolaan UP & TUP",
			eventType: "up_tup_revolving_monthly",
			eventTitle: title,
			entityType: "up_tup",
			entityNumber: entity,
			entityDetail: `${baseLabel}: ${formatIdDate(base)} • Batas: ${formatIdDate(deadline)}`,
			baseDateLabel: baseLabel,
			baseDate: base,
			deadlineDate: deadline,
			dayType: "calendar_day",
			...countdown(today, deadline, "calendar_day", calendar),
			nextScheduledTime: `${deadline} 08:00 WIB`,
			recipients: ["Operator Satker", "Bendahara Pengeluaran"],
			actionUrl: "/operator/up-tup",
			notes: formula.description,
		};
	};

	const lastRevolving = latest(["UP", "GUP", "GUP_NIHIL"]);
	if (lastRevolving)
		events.push(
			make("gup", lastRevolving, "Batas Pengajuan GUP", "Revolving UP Tunai Satker", "SP2D UP/GUP Terakhir"),
		);

	const lastTup = latest(["TUP"]);
	const lastClose = latest(["PTUP", "SETORAN_TUP"]);
	if (lastTup && !(lastClose && lastClose >= lastTup))
		events.push(
			make("ptup", lastTup, "Batas Pertanggungjawaban TUP (PTUP)", "Tambahan UP Satker", "SP2D TUP"),
		);

	return events;
}

/**
 * Mengambil seluruh event pengingat aktif dari database untuk Satker tertentu
 * Mengikuti spesifikasi context guard:
 * 1. Belanja Kontraktual dan Penyelesaian Tagihan dipisah secara tegas.
 * 2. Penyelesaian Tagihan: BAST/BAPP pada SPM-LS kontraktual non-pegawai, H+17 hari kerja kanonis, selesai saat receivedAtKppn terisi.
 * 3. Belanja Kontraktual: 3 sub-event (Kontrak Dini TW I, Distribusi TW II, Akselerasi 53 TW I).
 * 4. Capaian Output dan GUP/PTUP: formula deadline dari policy aktif, data dari laporan output dan transaksi UP/TUP.
 * Dispensasi SPM dan Revisi DIPA belum diturunkan dari data satker (UAT-15).
 */

export async function getActiveReminderEvents(
	db: DbClient | null,
	_orgId: string,
	fiscalYearId?: string,
	currentDateIso = todayWibIso(),
): Promise<ActiveReminderEvent[]> {
	const events: ActiveReminderEvent[] = [];
	const today = currentDateIso;

	if (!db) {
		failIfProduction(true, "Production database is not configured for active reminders.");
		return getMockActiveReminderEvents(today);
	}

	const calendar = await getWorkdayCalendar(db, 2026);

	try {
		// 1. Tagihan SPM-LS (Penyelesaian Tagihan - 10%)
		const spmRows = await db
			.select({
				id: spmLs.id,
				referenceNumber: spmLs.referenceNumber,
				bastBappDate: spmLs.bastBappDate,
				receivedAtKppn: spmLs.receivedAtKppn,
				isPegawai: spmLs.isPegawai,
				contractId: spmLs.contractId,
				contractNumber: contracts.contractNumber,
				accountCode: contracts.accountCode,
				contractValue: contracts.value,
			})
			.from(spmLs)
			.leftJoin(contracts, eq(spmLs.contractId, contracts.id))
			.where(
				and(
					fiscalYearId ? eq(spmLs.fiscalYearId, fiscalYearId) : sql`1=1`,
					isNull(spmLs.deletedAt),
				),
			);

		for (const spm of spmRows) {
			if (spm.isPegawai) continue; // Pengecualian belanja pegawai sesuai PER-5/PB/2024

			const bast = spm.bastBappDate;
			const deadline = addWorkdays(bast, 17, calendar);
			const isConverted = Boolean(spm.receivedAtKppn);

			if (isConverted && spm.receivedAtKppn) {
				const elapsed = countWorkdays(bast, spm.receivedAtKppn, calendar);
				const onTime = elapsed <= 17;
				events.push({
					id: `spm-done-${spm.id}`,
					indicatorKey: "invoice_timeliness",
					indicatorLabel: "Penyelesaian Tagihan",
					eventType: "spm_ls_contract_17d",
					eventTitle: "Penyelesaian Tagihan SPM-LS Kontraktual (17 Hari Kerja)",
					entityType: "spm_ls",
					entityNumber: spm.referenceNumber,
					entityDetail: `Kontrak ${spm.contractNumber ?? "-"} • Nilai Rp ${Number(spm.contractValue ?? 0).toLocaleString("id-ID")}`,
					baseDateLabel: "Tanggal BAST/BAPP",
					baseDate: bast,
					deadlineDate: deadline,
					daysRemaining: 0,
					dayType: "workday",
					status: "completed",
					statusLabel: onTime
						? `Selesai Tepat Waktu (H+${elapsed} HK)`
						: `Selesai Terlambat (H+${elapsed} HK)`,
					nextMilestone: "-",
					nextScheduledTime: "Konversi KPPN Tercatat",
					recipients: ["Operator Satker", "PPK Satker"],
					actionUrl: "/operator/data/contracts-invoices?tab=invoices",
					notes: `Konversi KPPN tercatat pada ${spm.receivedAtKppn}. Reminder ditutup secara otomatis.`,
				});
			} else {
				// Belum konversi KPPN - hitung remaining workdays
				let workdaysLeft = 0;
				let status: ActiveReminderEvent["status"] = "safe";
				let statusLabel = "";

				if (today > deadline) {
					const lateDays = countWorkdays(deadline, today, calendar);
					workdaysLeft = -lateDays;
					status = "overdue";
					statusLabel = `Terlambat (${lateDays} Hari Kerja Lewat H+17)`;
				} else {
					workdaysLeft = countWorkdays(today, deadline, calendar);
					if (workdaysLeft === 0) {
						status = "urgent";
						statusLabel = "H-0 Batas Hari Ini";
					} else if (workdaysLeft <= 2) {
						status = "urgent";
						statusLabel = `H-${workdaysLeft} Hari Kerja (Mendesak)`;
					} else if (workdaysLeft <= 5) {
						status = "warning";
						statusLabel = `H-${workdaysLeft} Hari Kerja (Perhatian)`;
					} else {
						status = "safe";
						statusLabel = `Aman (H-${workdaysLeft} Hari Kerja)`;
					}
				}

				const nextMilestone =
					workdaysLeft > 5
						? "H-5 Hari Kerja"
						: workdaysLeft > 2
							? "H-2 Hari Kerja"
							: workdaysLeft > 0
								? "H-0 Hari Kerja"
								: "Eskalasi Terlambat";

				events.push({
					id: `spm-active-${spm.id}`,
					indicatorKey: "invoice_timeliness",
					indicatorLabel: "Penyelesaian Tagihan",
					eventType: "spm_ls_contract_17d",
					eventTitle: "Penyelesaian Tagihan SPM-LS Kontraktual (17 Hari Kerja)",
					entityType: "spm_ls",
					entityNumber: spm.referenceNumber,
					entityDetail: `Kontrak ${spm.contractNumber ?? "-"} • Akun ${spm.accountCode ?? "-"} • Rp ${Number(spm.contractValue ?? 0).toLocaleString("id-ID")}`,
					baseDateLabel: "Tanggal BAST/BAPP",
					baseDate: bast,
					deadlineDate: deadline,
					daysRemaining: workdaysLeft,
					dayType: "workday",
					status,
					statusLabel,
					nextMilestone,
					nextScheduledTime: `${deadline} 08:00 WIB`,
					recipients: ["Operator Satker", "PPK Satker"],
					actionUrl: "/operator/data/contracts-invoices?tab=invoices",
					notes:
						"Ajukan SPM-LS dan pantau penerbitan SP2D sebelum batas 17 hari kerja sejak BAST/BAPP.",
				});
			}
		}

		// 2. Belanja Kontraktual (10% - 3 Event Terpisah)
		const contractRows = await db
			.select()
			.from(contracts)
			.where(
				and(
					fiscalYearId ? eq(contracts.fiscalYearId, fiscalYearId) : sql`1=1`,
					isNull(contracts.deletedAt),
				),
			);

		for (const c of contractRows) {
			const numVal = Number(c.value);
			const isEligible50Jt = numVal >= 50000000;
			const isAccount53 = c.accountCode.startsWith("53");
			const is53Eligible =
				isAccount53 &&
				numVal >= 50000000 &&
				numVal <= 200000000 &&
				c.paymentType === "sekaligus";

			// 2A. Kontrak Dini / Pra-DIPA (Target 31 Maret)
			if (isEligible50Jt) {
				const signedDate = c.signedAt;
				let status: ActiveReminderEvent["status"] = "completed";
				let statusLabel = "TTD Selesai";

				if (signedDate < "2026-01-01") {
					status = "completed";
					statusLabel = "Pra-DIPA (120 Poin KD)";
				} else if (signedDate <= "2026-03-31") {
					status = "completed";
					statusLabel = "Kontrak TW I (110 Poin KD)";
				} else if (signedDate > "2026-03-31") {
					status = "warning";
					statusLabel = "Lewat TW I (Tanpa Poin KD)";
				}

				events.push({
					id: `ctr-kd-${c.id}`,
					indicatorKey: "contractual",
					indicatorLabel: "Belanja Kontraktual",
					eventType: "early_contract_due",
					eventTitle: "Penyelesaian Kontrak Dini / Pra-DIPA (TW I)",
					entityType: "contract",
					entityNumber: c.contractNumber,
					entityDetail: `Akun ${c.accountCode} • Nilai Rp ${numVal.toLocaleString("id-ID")} • Tipe: ${c.paymentType}`,
					baseDateLabel: "Tanggal Kontrak",
					baseDate: signedDate,
					deadlineDate: "2026-03-31",
					daysRemaining: 0,
					dayType: "calendar_day",
					status,
					statusLabel,
					nextMilestone: "-",
					nextScheduledTime: "Evaluasi Triwulan I Selesai",
					recipients: ["Operator Satker", "PPK Satker"],
					actionUrl: "/operator/data/contracts-invoices?tab=contracts",
					notes:
						"Target pendaftaran dan penandatanganan kontrak sebelum akhir Triwulan I (31 Maret).",
				});
			}

			// 2B. Akselerasi Kontrak 53 TW I (Target SP2D TW I s.d. 31 Maret)
			if (is53Eligible) {
				const hasSp2d = Boolean(c.sp2dAt);
				let status: ActiveReminderEvent["status"] = "urgent";
				let statusLabel = "Belum Terbit SP2D";

				if (c.sp2dAt) {
					if (c.sp2dAt <= "2026-03-31") {
						status = "completed";
						statusLabel = "SP2D TW I (100 Poin)";
					} else if (c.sp2dAt <= "2026-06-30") {
						status = "completed";
						statusLabel = "SP2D TW II (90 Poin)";
					} else if (c.sp2dAt <= "2026-09-30") {
						status = "completed";
						statusLabel = "SP2D TW III (80 Poin)";
					} else {
						status = "warning";
						statusLabel = "SP2D TW IV (70 Poin)";
					}
				}

				events.push({
					id: `ctr-53-${c.id}`,
					indicatorKey: "contractual",
					indicatorLabel: "Belanja Kontraktual",
					eventType: "capital_53_contract_due",
					eventTitle: "Akselerasi Kontrak Belanja Modal 53 Rp50–200 Juta (TW I)",
					entityType: "contract",
					entityNumber: c.contractNumber,
					entityDetail: `Akun 53 Sekaligus • Nilai Rp ${numVal.toLocaleString("id-ID")} • SP2D: ${c.sp2dAt ?? "Menunggu"}`,
					baseDateLabel: c.sp2dAt ? "Tanggal SP2D" : "Tanggal Kontrak",
					baseDate: c.sp2dAt ?? c.signedAt,
					deadlineDate: "2026-03-31",
					daysRemaining: 0,
					dayType: "calendar_day",
					status,
					statusLabel,
					nextMilestone: hasSp2d ? "-" : "H-14 Kalender",
					nextScheduledTime: hasSp2d
						? "SP2D Terbit"
						: "Jadwal Evaluasi Triwulanan",
					recipients: ["Operator Satker", "PPK Satker"],
					actionUrl: "/operator/data/contracts-invoices?tab=contracts",
					notes:
						"Khusus kontrak akun 53 nilai Rp50–200 juta sekaligus dinilai dari tanggal SP2D TW I untuk meraih nilai 100.",
				});
			}
		}

		// 3 & 4. Capaian Output dan GUP/PTUP dari data satker, formula dari policy aktif (UAT-15).
		// Dispensasi SPM dan Revisi DIPA belum diturunkan dari data (di luar V2-AC-19).
		const policyRows = await db
			.select({
				eventType: reminderPolicies.eventType,
				deadlineFormula: reminderPolicies.deadlineFormula,
			})
			.from(reminderPolicies)
			.where(
				and(
					eq(reminderPolicies.isActive, true),
					inArray(reminderPolicies.eventType, [
						"output_report_monthly",
						"up_tup_revolving_monthly",
					]),
				),
			);
		const formulaOf = (eventType: string) =>
			policyRows.find((p) => p.eventType === eventType)?.deadlineFormula as
				| DeadlineFormula
				| undefined;

		const outputFormula = formulaOf("output_report_monthly");
		if (outputFormula) {
			const { year, month } = previousMonth(today);
			const reports = await db
				.select({
					reportedAt: outputReports.reportedAt,
					confirmed: outputReports.confirmed,
				})
				.from(outputReports)
				.where(
					and(
						fiscalYearId ? eq(outputReports.fiscalYearId, fiscalYearId) : sql`1=1`,
						eq(outputReports.month, month),
						isNull(outputReports.deletedAt),
					),
				);
			events.push(
				buildOutputReportEvent(outputFormula, year, month, reports, today, calendar),
			);
		}

		const revolvingFormula = formulaOf("up_tup_revolving_monthly");
		if (revolvingFormula) {
			const upTupRows = await db
				.select({ type: upTupTransactions.type, sp2dAt: upTupTransactions.sp2dAt })
				.from(upTupTransactions)
				.where(
					and(
						fiscalYearId
							? eq(upTupTransactions.fiscalYearId, fiscalYearId)
							: sql`1=1`,
						isNull(upTupTransactions.deletedAt),
					),
				);
			events.push(
				...buildRevolvingEvents(revolvingFormula, upTupRows, today, calendar),
			);
		}
	} catch (err) {
		console.error("Error fetching active reminder events from DB:", err);
		failIfProduction(true, `Active reminder query failed: ${(err as Error).message}`);
		return getMockActiveReminderEvents(today);
	}

	return events;
}

export function getMockActiveReminderEvents(
	_today = "2026-09-08",
): ActiveReminderEvent[] {
	return [
		{
			id: "spm-active-mock-1",
			indicatorKey: "invoice_timeliness",
			indicatorLabel: "Penyelesaian Tagihan",
			eventType: "spm_ls_contract_17d",
			eventTitle:
				"Penyelesaian Tagihan SPM-LS Kontraktual (17 Hari Kerja BAST)",
			entityType: "spm_ls",
			entityNumber: "SPM-LS/411782/002",
			entityDetail:
				"Kontrak KTR-2026/411782/02 • Belanja Jasa Konsultansi • Rp 450.000.000",
			baseDateLabel: "Tanggal BAST/BAPP",
			baseDate: "2026-08-12",
			deadlineDate: "2026-09-04",
			daysRemaining: -2,
			dayType: "workday",
			status: "overdue",
			statusLabel: "Terlambat (2 Hari Kerja Lewat H+17)",
			nextMilestone: "Eskalasi Terlambat",
			nextScheduledTime: "Segera Konversi KPPN",
			recipients: ["Operator Satker", "PPK Satker"],
			actionUrl: "/operator/data/contracts-invoices?tab=invoices",
			notes:
				"BAST tanggal 12-08-2026. Batas 17 hari kerja jatuh pada 04-09-2026. Segera koordinasikan konversi dengan KPPN.",
		},
		{
			id: "spm-active-mock-2",
			indicatorKey: "invoice_timeliness",
			indicatorLabel: "Penyelesaian Tagihan",
			eventType: "spm_ls_contract_17d",
			eventTitle:
				"Penyelesaian Tagihan SPM-LS Kontraktual (17 Hari Kerja BAST)",
			entityType: "spm_ls",
			entityNumber: "SPM-LS/411782/003",
			entityDetail:
				"Kontrak KTR-2026/411782/03 • Belanja Modal Peralatan • Rp 75.000.000",
			baseDateLabel: "Tanggal BAST/BAPP",
			baseDate: "2026-08-28",
			deadlineDate: "2026-09-22",
			daysRemaining: 10,
			dayType: "workday",
			status: "safe",
			statusLabel: "Aman (H-10 Hari Kerja)",
			nextMilestone: "H-5 Hari Kerja",
			nextScheduledTime: "2026-09-15 08:00 WIB",
			recipients: ["Operator Satker", "PPK Satker"],
			actionUrl: "/operator/data/contracts-invoices?tab=invoices",
			notes:
				"BAST tanggal 28-08-2026. Batas 17 hari kerja jatuh pada 22-09-2026. Proses penerbitan SPM sedang berjalan.",
		},
		{
			id: "ctr-53-mock-1",
			indicatorKey: "contractual",
			indicatorLabel: "Belanja Kontraktual",
			eventType: "capital_53_contract_due",
			eventTitle: "Akselerasi Kontrak Belanja Modal 53 Rp50–200 Juta (TW I)",
			entityType: "contract",
			entityNumber: "KTR-2026/411782/01",
			entityDetail:
				"Akun 532111 Sekaligus • Gedung Kantor • Rp 185.000.000 • SP2D: 25-03-2026",
			baseDateLabel: "Tanggal SP2D",
			baseDate: "2026-03-25",
			deadlineDate: "2026-03-31",
			daysRemaining: 0,
			dayType: "calendar_day",
			status: "completed",
			statusLabel: "SP2D TW I (100 Poin)",
			nextMilestone: "-",
			nextScheduledTime: "SP2D Terbit",
			recipients: ["Operator Satker", "PPK Satker"],
			actionUrl: "/operator/data/contracts-invoices?tab=contracts",
			notes:
				"SP2D terbit pada 25-03-2026 (Triwulan I) sehingga memperoleh nilai maksimal 100 pada komponen akselerasi 53.",
		},
		{
			id: "evt-co-realization-mock",
			indicatorKey: "output_achievement",
			indicatorLabel: "Capaian Output",
			eventType: "output_report_monthly",
			eventTitle:
				"Pelaporan & Konfirmasi Capaian Output (Open Period Reguler 7 HK)",
			entityType: "output_report",
			entityNumber: "Realisasi Kinerja Bulan Agustus 2026",
			entityDetail:
				"Open Period Reguler Nasional: 09 September 2026 (HK-7 September)",
			baseDateLabel: "Akhir Bulan Pelaporan",
			baseDate: "2026-08-31",
			deadlineDate: "2026-09-09",
			daysRemaining: 1,
			dayType: "workday",
			status: "urgent",
			statusLabel: "H-1 Hari Kerja (Besok Ditutup)",
			nextMilestone: "H-0 Hari Kerja",
			nextScheduledTime: "2026-09-09 08:00 WIB",
			recipients: ["Operator Satker", "PPK Satker"],
			actionUrl: "/operator/data/output-achievement",
			notes:
				"Pastikan seluruh RO telah dilaporkan progres PCRO dan RVRO serta disahkan oleh PPK.",
		},
		{
			id: "evt-co-target-mock",
			indicatorKey: "output_achievement",
			indicatorLabel: "Capaian Output",
			eventType: "output_target_update_due",
			eventTitle:
				"Pemutakhiran Proyeksi Target Triwulanan (10 Hari Kerja Awal TW)",
			entityType: "target_window",
			entityNumber: "Target Kinerja Triwulan IV TA 2026",
			entityDetail: "Jendela Regulasi: 01 Oktober 2026 s.d. 14 Oktober 2026",
			baseDateLabel: "Awal Triwulan IV",
			baseDate: "2026-10-01",
			deadlineDate: "2026-10-14",
			daysRemaining: 26,
			dayType: "workday",
			status: "safe",
			statusLabel: "Terjadwal (Buka 01 Okt 2026)",
			nextMilestone: "H-10 Hari Kerja",
			nextScheduledTime: "2026-10-01 08:00 WIB",
			recipients: ["Operator Satker", "PPK Satker"],
			actionUrl: "/operator/data/output-achievement",
			notes:
				"Jalur pemutakhiran fleksibel tersedia jika satker mengalami perubahan/revisi DIPA.",
		},
		{
			id: "evt-up-tup-mock",
			indicatorKey: "up_tup",
			indicatorLabel: "Pengelolaan UP & TUP",
			eventType: "up_tup_revolving_monthly",
			eventTitle: "Batas Revolving GUP Bulanan (30 Hari Kalender)",
			entityType: "up_tup",
			entityNumber: "Rekening UP Tunai Satker",
			entityDetail:
				"SP2D Terakhir: 15 Agustus 2026 • Batas 30 Hari: 14 September 2026",
			baseDateLabel: "Tanggal SP2D Terakhir",
			baseDate: "2026-08-15",
			deadlineDate: "2026-09-14",
			daysRemaining: 6,
			dayType: "calendar_day",
			status: "warning",
			statusLabel: "H-6 Hari Kalender",
			nextMilestone: "H-3 Hari Kalender",
			nextScheduledTime: "2026-09-11 08:00 WIB",
			recipients: ["Operator Satker", "Bendahara Pengeluaran"],
			actionUrl: "/operator/up-tup",
			notes:
				"Revolving GUP minimal 50% nominal UP untuk menjaga nilai optimal rasio GUP disebulankan.",
		},
		{
			id: "evt-dipa-mock",
			indicatorKey: "dipa_revision",
			indicatorLabel: "Revisi DIPA",
			eventType: "dipa_revision_quarterly",
			eventTitle: "Batas Akhir Revisi DIPA Triwulanan (TW III)",
			entityType: "dipa",
			entityNumber: "DIPA Petikan Satker TA 2026",
			entityDetail: "Batas Akhir Triwulan III: 30 September 2026",
			baseDateLabel: "Awal Triwulan III",
			baseDate: "2026-07-01",
			deadlineDate: "2026-09-30",
			daysRemaining: 22,
			dayType: "calendar_day",
			status: "warning",
			statusLabel: "H-22 Hari Kalender (Akhir TW III)",
			nextMilestone: "H-14 Hari Kalender",
			nextScheduledTime: "2026-09-16 08:00 WIB",
			recipients: ["Operator Satker", "PPK Satker"],
			actionUrl: "/operator/dipa-revision",
			notes: "Pengajuan revisi DIPA triwulan III dibuka sampai akhir September.",
		},
		{
			id: "evt-spm-disp-mock",
			indicatorKey: "spm_dispensation",
			indicatorLabel: "Dispensasi SPM",
			eventType: "spm_dispensation_q4",
			eventTitle: "Batas Pengajuan SPM Dispensasi Akhir Tahun (TW IV)",
			entityType: "spm_q4",
			entityNumber: "Pengajuan SPM Triwulan IV TA 2026",
			entityDetail:
				"Langkah-Langkah Akhir Tahun (LLAT) 2026 • Batas: 31 Desember 2026",
			baseDateLabel: "Awal Triwulan IV",
			baseDate: "2026-10-01",
			deadlineDate: "2026-12-31",
			daysRemaining: 114,
			dayType: "calendar_day",
			status: "safe",
			statusLabel: "Aman (Target < 5.00‰ SPM Q4)",
			nextMilestone: "H-21 Hari Kalender",
			nextScheduledTime: "2026-12-10 08:00 WIB",
			recipients: ["Operator Satker", "PPK Satker"],
			actionUrl: "/operator/data/spm-dispensation",
			notes:
				"Dispensasi SPM dihitung dari rasio permil SPM yang diajukan di luar batas waktu resmi.",
		},
	];
}
