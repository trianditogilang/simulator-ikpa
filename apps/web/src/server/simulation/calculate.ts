import { createHash } from "node:crypto";
import { assertOperatorOrgScope } from "@simulator-ikpa/access-control";
import type { AccessResolution } from "@simulator-ikpa/contracts";
import type { DbClient } from "@simulator-ikpa/db";
import { logEvent } from "../request-log.server";
import {
	assessmentExclusionPolicies,
	assessmentExclusionProposals,
	budgets,
	contracts,
	dipaRevisions,
	fiscalYears,
	kkpUsages,
	organizations,
	outputReports,
	realizations,
	rpdLines,
	ruleSets,
	scoreSnapshots,
	simulations,
	spmLs,
	spmQ4,
	upTupTransactions,
	workdays,
} from "@simulator-ikpa/db/schema";
import type { EngineInput } from "@simulator-ikpa/ikpa-engine";
import {
	calculateOutputReportDeadline,
	calculateIkpa,
	parseRuleSet,
} from "@simulator-ikpa/ikpa-engine";
import { and, eq, isNull } from "drizzle-orm";
import { resolveOutputAssessmentEligibility } from "../policy/fairness-resolver";


export interface UpTupAssumptionInput {
	nilaiUP: string;
	nilaiRencanaGUP: string;
	tanggalGUPSebelumnya: string;
	tanggalRencanaGUP: string;
	tupTepat?: number;
	tupTerlambat?: number;
	ptupTepat?: number;
	gupNihilCount?: number;
	setoranTepat?: number;
	kkpNominal?: string;
	kkpTanggal?: string;
}

export interface CalculateParams {
	orgId: string;
	fiscalYearId: string;
	period: { kind: "month" | "quarter" | "semester" | "year"; value: number };
	simulationType: "actual" | "forecast" | "scenario";
	targetScore?: string;
	overrides?: Record<string, string>;
	assumptions?: {
		upTup?: UpTupAssumptionInput | null;
		dispensasi?: { dispensationCount: number; totalSpmQ4: number } | null;
	};
	simulationName?: string;
	requestId?: string | null;
}

function hashInput(input: unknown): string {
	return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

export async function calculateAndPersistSnapshot(
	db: DbClient,
	access: AccessResolution,
	params: CalculateParams,
	meta: { actorId: string },
) {
	const started = performance.now();
	const { orgId } = assertOperatorOrgScope(access, params.orgId);

	const [fy] = await db
		.select()
		.from(fiscalYears)
		.where(eq(fiscalYears.id, params.fiscalYearId))
		.limit(1);
	if (!fy || fy.orgId !== orgId) throw new Error("Fiscal year tidak valid.");

	const [org] = await db
		.select()
		.from(organizations)
		.where(eq(organizations.id, orgId))
		.limit(1);
	if (!org) throw new Error("Organisasi tidak ditemukan.");

	const [ruleSetRow] = await db
		.select()
		.from(ruleSets)
		.where(eq(ruleSets.id, fy.activeRuleSetId))
		.limit(1);
	if (!ruleSetRow) throw new Error("Rule set aktif tidak ditemukan.");
	const ruleSetConfig = parseRuleSet(ruleSetRow.configJson);

	// Load domain data (scoped)
	const [
		rpdRows,
		realRows,
		budgetRows,
		revisionRows,
		contractRows,
		spmLsRows,
		upTupRows,
		kkpRows,
		outputRows,
		spmQ4Rows,
		workdayRows,
		policyRows,
		proposalRows,
	] = await Promise.all([

		db
			.select()
			.from(rpdLines)
			.where(and(eq(rpdLines.fiscalYearId, fy.id), isNull(rpdLines.deletedAt))),
		db
			.select()
			.from(realizations)
			.where(
				and(
					eq(realizations.fiscalYearId, fy.id),
					isNull(realizations.deletedAt),
				),
			),
		db
			.select()
			.from(budgets)
			.where(and(eq(budgets.fiscalYearId, fy.id), isNull(budgets.deletedAt))),
		db
			.select()
			.from(dipaRevisions)
			.where(
				and(
					eq(dipaRevisions.fiscalYearId, fy.id),
					isNull(dipaRevisions.deletedAt),
				),
			),
		db
			.select()
			.from(contracts)
			.where(
				and(eq(contracts.fiscalYearId, fy.id), isNull(contracts.deletedAt)),
			),
		db
			.select()
			.from(spmLs)
			.where(and(eq(spmLs.fiscalYearId, fy.id), isNull(spmLs.deletedAt))),
		db
			.select()
			.from(upTupTransactions)
			.where(
				and(
					eq(upTupTransactions.fiscalYearId, fy.id),
					isNull(upTupTransactions.deletedAt),
				),
			),
		db
			.select()
			.from(kkpUsages)
			.where(
				and(eq(kkpUsages.fiscalYearId, fy.id), isNull(kkpUsages.deletedAt)),
			),
		db
			.select()
			.from(outputReports)
			.where(
				and(
					eq(outputReports.fiscalYearId, fy.id),
					isNull(outputReports.deletedAt),
				),
			),
		db
			.select()
			.from(spmQ4)
			.where(and(eq(spmQ4.fiscalYearId, fy.id), isNull(spmQ4.deletedAt))),
		// Semua tahun: tenggat Desember bisa jatuh di Januari (UAT-08).
		db.select().from(workdays),
		db
			.select()
			.from(assessmentExclusionPolicies)
			.where(
				and(
					eq(assessmentExclusionPolicies.status, "published"),
					eq(assessmentExclusionPolicies.indicatorKey, "output_achievement"),
				),
			)
			.catch(() => []),
		db
			.select()
			.from(assessmentExclusionProposals)
			.where(
				and(
					eq(assessmentExclusionProposals.organizationId, orgId),
					eq(assessmentExclusionProposals.fiscalYearId, fy.id),
				),
			)
			.catch(() => []),
	]);



	// Build EngineInput (ponytail: minimal mapping, missing fields default to 0/empty; engine handles incomplete)
	const holidays = workdayRows
		.filter((w) => w.isHoliday)
		.map((w) => w.date as string);
	const workdayOverrides = workdayRows
		.filter((w) => !w.isHoliday)
		.map((w) => w.date as string);

	// rpdDeviation: group by month 1..maxEvalMonth (Jan-Nov, divisor n based on evaluation period context)
	const maxEvalMonth = (() => {
		if (params.period.kind === "month") {
			return Math.min(Math.max(params.period.value, 1), 11);
		}
		if (params.period.kind === "quarter") {
			return Math.min(Math.max(params.period.value * 3, 1), 11);
		}
		if (params.period.kind === "semester") {
			return Math.min(Math.max(params.period.value * 6, 1), 11);
		}
		return 11;
	})();

	const rpdMonths = Array.from({ length: maxEvalMonth }, (_, i) => {
		const month = i + 1;
		const planned: Record<string, string> = {
			"51": "0",
			"52": "0",
			"53": "0",
			"57": "0",
		};
		const realized: Record<string, string> = {
			"51": "0",
			"52": "0",
			"53": "0",
			"57": "0",
		};
		for (const r of rpdRows.filter((r) => r.month === month)) {
			planned[r.accountCode] = r.amount as string;
		}
		for (const r of realRows.filter((r) => r.month === month)) {
			realized[r.accountCode] = r.amount as string;
		}
		return { month, planned, realized };
	});

	const budgetByType: Record<string, string> = {
		"51": "0",
		"52": "0",
		"53": "0",
		"57": "0",
	};
	for (const b of budgetRows) {
		budgetByType[b.accountCode] = b.amount as string;
	}

	// absorption quarters: cumulative aggregation Jan..end of quarter for quarters 1..maxEvalQuarter
	const maxEvalQuarter = (() => {
		if (params.period.kind === "quarter") {
			return Math.min(Math.max(params.period.value, 1), 4);
		}
		if (params.period.kind === "month") {
			return Math.min(Math.max(Math.ceil(params.period.value / 3), 1), 4);
		}
		if (params.period.kind === "semester") {
			return Math.min(Math.max(params.period.value * 2, 1), 4);
		}
		return 4;
	})();

	const quarters = Array.from({ length: maxEvalQuarter }, (_, idx) => {
		const q = (idx + 1) as 1 | 2 | 3 | 4;
		const endMonth = q * 3;
		const realized: Record<string, string> = {
			"51": "0",
			"52": "0",
			"53": "0",
			"57": "0",
		};
		const budget: Record<string, string> = { ...budgetByType };
		// sum realizations cumulatively from month 1 through end of quarter q
		for (const acc of ["51", "52", "53", "57"] as const) {
			let sum = 0;
			for (let m = 1; m <= endMonth; m++) {
				const row = realRows.find(
					(r) => r.month === m && r.accountCode === acc,
				);
				if (row) sum += parseFloat(row.amount as string);
			}
			realized[acc] = sum.toFixed(2);
		}
		return { quarter: q, realized, budget };
	});

	const baseUpTup = upTupRows.map((u) => ({
		id: u.id,
		type: (u.type === "UP" ||
		u.type === "GUP" ||
		u.type === "GUP_NIHIL" ||
		u.type === "TUP" ||
		u.type === "PTUP" ||
		u.type === "SETORAN_TUP"
			? u.type
			: "UP") as
			| "UP"
			| "GUP"
			| "GUP_NIHIL"
			| "TUP"
			| "PTUP"
			| "SETORAN_TUP",
		amount: u.amount as string,
		date: u.sp2dAt as string,
		settlementDate: (u.settlementDate as string) ?? null,
		isSettled: u.isSettled ?? false,
	}));
	const baseKkp = kkpRows.map((k) => ({
		id: k.id,
		amount: k.amount as string,
		date:
			(k.usageDate as string) ??
			`${fy.year}-${String(k.month).padStart(2, "0")}-15`,
	}));

	// Asumsi operasional (forecast/scenario saja; actual selalu data tersimpan)
	const assumptionUpTup = params.assumptions?.upTup;
	const useAssumptions = params.simulationType !== "actual" && Boolean(assumptionUpTup);
	if (useAssumptions && assumptionUpTup) {
		const base = assumptionUpTup.tanggalGUPSebelumnya || `${fy.year}-05-05`;
		const rencana = assumptionUpTup.tanggalRencanaGUP || base;
		const addDays = (iso: string, days: number): string => {
			const d = new Date(`${iso}T00:00:00Z`);
			if (Number.isNaN(d.getTime())) return iso;
			return new Date(d.getTime() + days * 86400000).toISOString().slice(0, 10);
		};
		const count = (n: unknown): number =>
			typeof n === "number" && Number.isFinite(n)
				? Math.min(Math.max(Math.floor(n), 0), 20)
				: 0;
		baseUpTup.push({
			id: "asumsi-gup-1",
			type: "UP",
			amount: String(Number(assumptionUpTup.nilaiRencanaGUP) || 0),
			date: base,
			settlementDate: rencana,
			isSettled: true,
		});
		for (let i = 0; i < count(assumptionUpTup.tupTepat); i++)
			baseUpTup.push({ id: `asumsi-tup-${i}`, type: "TUP", amount: "1000000", date: base, settlementDate: addDays(base, 20), isSettled: true });
		for (let i = 0; i < count(assumptionUpTup.tupTerlambat); i++)
			baseUpTup.push({ id: `asumsi-tup-lambat-${i}`, type: "TUP", amount: "1000000", date: base, settlementDate: addDays(base, 35), isSettled: true });
		for (let i = 0; i < count(assumptionUpTup.ptupTepat); i++)
			baseUpTup.push({ id: `asumsi-ptup-${i}`, type: "TUP", amount: "1000000", date: base, settlementDate: addDays(base, 20), isSettled: true });
		for (let i = 0; i < count(assumptionUpTup.gupNihilCount); i++)
			baseUpTup.push({ id: `asumsi-nihil-${i}`, type: "UP", amount: "0", date: base, settlementDate: addDays(base, 10), isSettled: true });
		for (let i = 0; i < count(assumptionUpTup.setoranTepat); i++)
			baseUpTup.push({ id: `asumsi-setoran-${i}`, type: "TUP", amount: "1000000", date: base, settlementDate: addDays(base, 20), isSettled: true });
		const kkpNum = Number(assumptionUpTup.kkpNominal);
		if (Number.isFinite(kkpNum) && kkpNum > 0)
			baseKkp.push({ id: "asumsi-kkp-1", amount: String(kkpNum), date: assumptionUpTup.kkpTanggal || base });
	}

	const assumptionDisp = params.assumptions?.dispensasi;
	const useDisp = params.simulationType !== "actual" && Boolean(assumptionDisp);

	const engineInput: EngineInput = {
		ruleSetId: ruleSetRow.id,
		ruleSetVersion:
			parseInt(ruleSetRow.version.split(".").join("") || "1", 10) || 1,
		organizationId: orgId,
		fiscalYear: fy.year,
		period: params.period as EngineInput["period"],
		isBlu: org.isBlu ?? false,
		targetScore: params.targetScore ?? "95.00",
		simulationType: params.simulationType,
		dipaRevision: (() => {
			const eligible =
				(ruleSetConfig.revisionEligibilityCodes as string[]) ?? [];
			const parseCodes = (c: string): string[] =>
				String(c ?? "")
					.split(/[,\s;|/]+/)
					.map((s) => s.trim())
					.filter(Boolean);
			const isAwal = (c: string): boolean => {
				const u = String(c ?? "").trim().toUpperCase();
				return u === "DIPA-AWAL" || u.startsWith("DIPA-AWAL");
			};
			const wibMonth = (iso: string): { year: number; month: number } | null => {
				const d = new Date(`${iso}T00:00:00+07:00`);
				if (Number.isNaN(d.getTime())) return null;
				const fmt = new Intl.DateTimeFormat("en-CA", {
					timeZone: "Asia/Jakarta",
					year: "numeric",
					month: "2-digit",
				});
				const parts = fmt.formatToParts(d);
				const year = Number(parts.find((p) => p.type === "year")?.value);
				const month = Number(parts.find((p) => p.type === "month")?.value);
				return Number.isFinite(year) && Number.isFinite(month)
					? { year, month }
					: null;
			};
			let s1 = 0;
			let s2 = 0;
			const changes: boolean[] = [];
			for (const r of revisionRows) {
				const before = Number.parseFloat(r.paguBefore as string) || 0;
				const after = Number.parseFloat(r.paguAfter as string) || 0;
				const changed = Math.abs(after - before) > 0.005;
				changes.push(changed);
				if (isAwal(r.revisionCode as string)) continue;
				if (changed) continue;
				if (!parseCodes(r.revisionCode as string).some((c) => eligible.includes(c)))
					continue;
				const parts = wibMonth(r.revisionDate as string);
				if (!parts || parts.year !== fy.year) continue;
				if (parts.month <= 6) s1++;
				else s2++;
			}
			return {
				semester1Revisions: s1,
				semester2Revisions: s2,
				hasBudgetChange: changes,
			};
		})(),
		rpdDeviation: {
			months: rpdMonths as never,
			budgetByType: budgetByType as never,
		},
		absorption: { quarters: quarters as never },
		contractual: {
			contracts: contractRows.map((c) => ({
				id: c.id,
				contractNumber: c.contractNumber,
				accountCode: c.accountCode,
				amount: c.value as string,
				signedDate: c.signedAt as string,
				paymentType: c.paymentType as "sekaligus" | "termin",
				sp2dDate: (c.sp2dAt as string) || null,
				submittedDate: (c.sp2dAt as string) ?? (c.signedAt as string),
				isEarlyProcurement: false,
			})),
			accelerations53: [],
			fiscalYear: fy.year,
		},
		invoiceTimeliness: {
			invoices: spmLsRows.map((s) => ({
				id: s.id,
				referenceNumber: s.referenceNumber ?? undefined,
				contractId: s.contractId ?? undefined,
				bastDate: s.bastBappDate as string,
				spmDate: (s.receivedAtKppn as string) || undefined,
				isPegawai: s.isPegawai ?? false,
				isContractual: true,
			})),
			workdayCalendar: { holidays, workdays: workdayOverrides },
		},
		upTup: {
			transactions: baseUpTup,
			kkpTransactions: baseKkp,
		},
		outputAchievement: {
			reports: outputRows.map((o) => {
				const eligibility = resolveOutputAssessmentEligibility({
					roCode: o.roCode,
					periodMonth: o.month,
					year: fy.year,
					organizationId: orgId,
					publishedPolicies: policyRows as never,
					operatorProposals: proposalRows as never,
				});
				const deadline = calculateOutputReportDeadline(fy.year, o.month, {
					holidays,
					workdays: workdayOverrides,
				});
				return {
					id: o.id,
					roCode: o.roCode,
					month: o.month,
					period: o.month,
					rvro: o.rvro as string,
					volumeDipa: o.volumeDipa as string,
					pcro: o.pcro as string,
					tpcro: o.tpcro as string,
					target: o.volumeDipa as string,
					realized: o.rvro as string,
					reportedDate: o.reportedAt
						? new Date(o.reportedAt).toISOString().slice(0, 10)
						: null,
					deadlineDate: deadline,
					confirmed: o.confirmed ?? false,
					isExcluded: eligibility.assessmentStatus === "excluded",
					exclusionReason: eligibility.exclusionReason ?? undefined,
				};
			}),
			evalPeriod: params.period.kind === "month" ? params.period.value : undefined,
		},


		spmDispensation: (() => {
			if (useDisp && assumptionDisp) {
				const disp = Math.max(0, Math.floor(assumptionDisp.dispensationCount));
				const total = Math.max(0, Math.floor(assumptionDisp.totalSpmQ4));
				if (disp > total) {
					throw new Error(
						"Jumlah SPM dispensasi tidak boleh melebihi total SPM Q4.",
					);
				}
				return {
					dispensationCount: disp,
					totalSpmQ4: total,
				};
			}
			return {
				dispensationCount: spmQ4Rows.filter((r) => r.isDispensasi).length,
				totalSpmQ4: spmQ4Rows.length,
			};
		})(),
		overrides: params.overrides as never,
	};

	const output = calculateIkpa(engineInput, ruleSetConfig);
	const inputHash = hashInput(engineInput);
	const periodEnd = `${fy.year}-${String(params.period.value).padStart(2, "0")}-01`;

	// Idempotency: for actual simulations, check if snapshot already exists for this period
	if (params.simulationType === "actual") {
		const existing = await db
			.select({
				snapshot: scoreSnapshots,
				simulation: simulations,
			})
			.from(scoreSnapshots)
			.innerJoin(simulations, eq(scoreSnapshots.simulationId, simulations.id))
			.where(
				and(
					eq(simulations.fiscalYearId, fy.id),
					eq(simulations.type, "actual"),
					eq(scoreSnapshots.periodEnd, periodEnd),
					isNull(simulations.deletedAt),
				),
			)
			.limit(1);

		if (existing.length > 0) {
			const existingItem = existing[0];
			// If input hash is identical, return directly without DB write
			if (existingItem.snapshot.inputHash === inputHash) {
				return {
					simulation: existingItem.simulation,
					snapshot: existingItem.snapshot,
					output,
					inputHash,
					domainCounts: {
						dipa: revisionRows.length,
						rpd: rpdRows.length,
						real: realRows.length,
						contract: contractRows.length,
						spmLs: spmLsRows.length,
						upTup: upTupRows.length,
						output: outputRows.length,
						spmQ4: spmQ4Rows.length,
					},
				};
			}

			// If data changed, update existing snapshot in-place (no duplicate rows created!)
			const [updatedSnapshot] = await db
				.update(scoreSnapshots)
				.set({
					totalScore: output.totalScore,
					breakdownJson: output as never,
					ruleSetVersion: ruleSetRow.version,
					ruleSetId: ruleSetRow.id,
					inputHash,
				})
				.where(eq(scoreSnapshots.id, existingItem.snapshot.id))
				.returning();

			return {
				simulation: existingItem.simulation,
				snapshot: updatedSnapshot || existingItem.snapshot,
				output,
				inputHash,
				domainCounts: {
					dipa: revisionRows.length,
					rpd: rpdRows.length,
					real: realRows.length,
					contract: contractRows.length,
					spmLs: spmLsRows.length,
					upTup: upTupRows.length,
					output: outputRows.length,
					spmQ4: spmQ4Rows.length,
				},
			};
		}
	}

	// Validation: scenario requires at least 1 override or assumption
	if (params.simulationType === "scenario") {
		const hasOverrides = params.overrides && Object.keys(params.overrides).length > 0;
		const hasAssumptions = Boolean(params.assumptions?.upTup || params.assumptions?.dispensasi);
		if (!hasOverrides && !hasAssumptions) {
			throw new Error(
				"Belum ada asumsi yang berubah. Skenario hanya dapat disimpan setelah Anda mengubah minimal satu asumsi.",
			);
		}

		// Detect slot letter A, B, or C from simulation name
		const slotMatch =
			params.simulationName?.match(/Skenario\s+([A-C])/i) ||
			params.simulationName?.match(/^\[([A-C])\]/i) ||
			params.simulationName?.match(/^([A-C]):/i);
		const slotLetter = slotMatch ? slotMatch[1].toUpperCase() : null;

		// Check if an existing scenario matches this slot in this fiscal year
		let existingScenarioSim = null;
		if (slotLetter) {
			const candidateSims = await db
				.select()
				.from(simulations)
				.where(
					and(
						eq(simulations.fiscalYearId, fy.id),
						eq(simulations.type, "scenario"),
						isNull(simulations.deletedAt),
					),
				);

			existingScenarioSim =
				candidateSims.find((s) => {
					const nameUpper = s.name.toUpperCase();
					return (
						nameUpper.includes(`SKENARIO ${slotLetter}`) ||
						nameUpper.startsWith(`[${slotLetter}]`) ||
						nameUpper.startsWith(`${slotLetter}:`)
					);
				}) || null;
		}

		// If existing slot scenario exists -> REWRITE in-place!
		if (existingScenarioSim) {
			const targetSimId = existingScenarioSim.id;

			// 1. Update simulation metadata
			const [updatedSim] = await db
				.update(simulations)
				.set({
					name: params.simulationName ?? existingScenarioSim.name,
					targetScore: params.targetScore ?? existingScenarioSim.targetScore,
					updatedAt: new Date(),
				})
				.where(eq(simulations.id, targetSimId))
				.returning();

			// 2. Overwrite simulation overrides
			const { simulationOverrides } = await import("@simulator-ikpa/db/schema");
			await db
				.delete(simulationOverrides)
				.where(eq(simulationOverrides.simulationId, targetSimId));

			if (params.overrides) {
				for (const [k, v] of Object.entries(params.overrides)) {
					await db.insert(simulationOverrides).values({
						simulationId: targetSimId,
						entityType: k,
						patchJson: { value: v },
					});
				}
			}

			if (params.assumptions) {
				await db.insert(simulationOverrides).values({
					simulationId: targetSimId,
					entityType: "assumptions",
					patchJson: params.assumptions as never,
				});
			}

			// 3. Update or insert snapshot for this scenario
			const [existingSnap] = await db
				.select()
				.from(scoreSnapshots)
				.where(eq(scoreSnapshots.simulationId, targetSimId))
				.limit(1);

			let finalSnapshot = existingSnap;
			if (existingSnap) {
				const [updatedSnap] = await db
					.update(scoreSnapshots)
					.set({
						periodEnd,
						totalScore: output.totalScore,
						breakdownJson: output as never,
						ruleSetVersion: ruleSetRow.version,
						ruleSetId: ruleSetRow.id,
						inputHash,
					})
					.where(eq(scoreSnapshots.id, existingSnap.id))
					.returning();
				finalSnapshot = updatedSnap || existingSnap;
			} else {
				const [newSnap] = await db
					.insert(scoreSnapshots)
					.values({
						simulationId: targetSimId,
						periodEnd,
						totalScore: output.totalScore,
						breakdownJson: output as never,
						ruleSetVersion: ruleSetRow.version,
						ruleSetId: ruleSetRow.id,
						inputHash,
						createdBy: meta.actorId,
					})
					.returning();
				finalSnapshot = newSnap;
			}

			return {
				simulation: updatedSim || existingScenarioSim,
				snapshot: finalSnapshot,
				output,
				inputHash,
				domainCounts: {
					dipa: revisionRows.length,
					rpd: rpdRows.length,
					real: realRows.length,
					contract: contractRows.length,
					spmLs: spmLsRows.length,
					upTup: upTupRows.length,
					output: outputRows.length,
					spmQ4: spmQ4Rows.length,
				},
			};
		}
	}

	// Simulation, overrides and snapshot commit together (pg Pool, MIG-01), so a
	// failure never leaves a simulation without its snapshot.
	const doPersist = async (tx: DbClient) => {
		const [simulation] = await tx
			.insert(simulations)
			.values({
				fiscalYearId: fy.id,
				name: params.simulationName ?? `${params.simulationType === "actual" ? "Aktual" : params.simulationType === "scenario" ? "Skenario" : "Proyeksi"} Bulan ${params.period.value} - ${new Date().toLocaleTimeString("id-ID")}`,
				type: params.simulationType,
				targetScore: params.targetScore ?? null,
				createdBy: meta.actorId,
			})
			.returning();

		if (params.overrides) {
			const { simulationOverrides } = await import("@simulator-ikpa/db/schema");
			for (const [k, v] of Object.entries(params.overrides)) {
				await tx.insert(simulationOverrides).values({
					simulationId: simulation.id,
					entityType: k,
					patchJson: { value: v },
				});
			}
		}

		if (params.assumptions) {
			const { simulationOverrides } = await import("@simulator-ikpa/db/schema");
			await tx.insert(simulationOverrides).values({
				simulationId: simulation.id,
				entityType: "assumptions",
				patchJson: params.assumptions as never,
			});
		}

		const [snapshot] = await tx
			.insert(scoreSnapshots)
			.values({
				simulationId: simulation.id,
				periodEnd,
				totalScore: output.totalScore,
				breakdownJson: output as never,
				ruleSetVersion: ruleSetRow.version,
				ruleSetId: ruleSetRow.id,
				inputHash,
				createdBy: meta.actorId,
			})
			.returning();

		return {
			simulation,
			snapshot,
			output,
			inputHash,
			domainCounts: {
				dipa: revisionRows.length,
				rpd: rpdRows.length,
				real: realRows.length,
				contract: contractRows.length,
				spmLs: spmLsRows.length,
				upTup: upTupRows.length,
				output: outputRows.length,
				spmQ4: spmQ4Rows.length,
			},
		};
	};

	const persisted = await db.transaction((tx) => doPersist(tx as unknown as DbClient));
	logEvent("calculation", {
		simulationType: params.simulationType,
		durationMs: Math.round(performance.now() - started),
	});
	return persisted;
}
