import { eq } from "drizzle-orm";
import type { DbClient } from "./client";
import {
	budgets,
	contracts,
	dipaRevisions,
	kkpUsages,
	outputReports,
	outputTargetPlans,
	realizations,
	roBudgetRealizations,
	rpdLines,
	spmLs,
	targetUpdateWindows,
	upTupTransactions,
} from "./schema/index";

/** Quarterly target update windows for one fiscal year 2026 (seed section 11). */
export async function seedTargetUpdateWindows(
	db: DbClient,
	fiscalYearId: string,
	createdBy: string,
) {
	// 11. Target Update Windows 2026
	console.log("  -> Seeding Target Update Windows 2026...");
	const windows = [
		{
			fiscalYearId: fiscalYearId,
			quarter: 1,
			opensAt: new Date("2026-01-01T00:00:00Z"),
			closesAt: new Date("2026-04-30T23:59:59Z"),
			status: "closed" as const,
			sourceReference: "Periode Pengisian dan Pelaporan s.d. 30 April 2026",
		},
		{
			fiscalYearId: fiscalYearId,
			quarter: 2,
			opensAt: new Date("2026-04-01T00:00:00Z"),
			closesAt: new Date("2026-04-30T23:59:59Z"),
			status: "closed" as const,
			sourceReference: "Periode Pengisian dan Pelaporan s.d. 30 April 2026",
		},
		{
			fiscalYearId: fiscalYearId,
			quarter: 3,
			opensAt: new Date("2026-07-01T00:00:00Z"),
			closesAt: new Date("2026-07-14T23:59:59Z"),
			status: "closed" as const,
			sourceReference: "Periode Pengisian dan Pelaporan s.d. 14 Juli 2026",
		},
		{
			fiscalYearId: fiscalYearId,
			quarter: 4,
			opensAt: new Date("2026-10-01T00:00:00Z"),
			closesAt: new Date("2026-10-14T23:59:59Z"),
			status: "scheduled" as const,
			sourceReference: "Periode Pengisian dan Pelaporan s.d. 14 Oktober 2026",
		},
	];

	for (const w of windows) {
		await db
			.insert(targetUpdateWindows)
			.values({ ...w, createdBy: createdBy })
			.onConflictDoUpdate({
				target: [targetUpdateWindows.fiscalYearId, targetUpdateWindows.quarter],
				set: {
					opensAt: w.opensAt,
					closesAt: w.closesAt,
					status: w.status,
					sourceReference: w.sourceReference,
					updatedAt: new Date(),
				},
			});
	}
}

/**
 * Sample transactions Jan–Sep 2026 for one satker (seed sections 12–19).
 * Shared by the local seed and the public demo sandbox (DEMO-01).
 */
export async function seedSampleData(
	db: DbClient,
	{ orgId, fiscalYearId, userId }: { orgId: string; fiscalYearId: string; userId: string },
) {
	// 12. Output Target Plans (RO 001, RO 002, RO 003)
	console.log("  -> Seeding Output Target Plans...");
	const ro1Targets = Array.from({ length: 12 }, (_, i) => ({
		month: i + 1,
		targetRvro: 1,
		targetPcro: 8.33,
		cumulativeTargetRvro: i + 1,
		cumulativeTargetPcro: Math.min(100, Math.round((i + 1) * 8.333 * 100) / 100),
	}));
	ro1Targets[11].cumulativeTargetPcro = 100;

	const ro2PcroDist = [5, 5, 10, 10, 10, 15, 10, 10, 10, 10, 5, 0];
	let ro2CumPcro = 0;
	const ro2Targets = Array.from({ length: 12 }, (_, i) => {
		ro2CumPcro += ro2PcroDist[i];
		return {
			month: i + 1,
			targetRvro: i === 11 ? 1 : 0,
			targetPcro: ro2PcroDist[i],
			cumulativeTargetRvro: i === 11 ? 1 : 0,
			cumulativeTargetPcro: Math.min(100, ro2CumPcro),
		};
	});

	const ro3Targets = Array.from({ length: 12 }, (_, i) => {
		const isQEnd = (i + 1) % 3 === 0;
		return {
			month: i + 1,
			targetRvro: isQEnd ? 1 : 0,
			targetPcro: isQEnd ? 25 : 0,
			cumulativeTargetRvro: Math.floor((i + 1) / 3),
			cumulativeTargetPcro: Math.floor((i + 1) / 3) * 25,
		};
	});

	const targetPlansData = [
		{
			organizationId: orgId,
			fiscalYearId: fiscalYearId,
			roCode: "5241.AAA.001",
			roName: "Layanan Perkantoran dan Operasional Satker",
			volumeDipa: "12",
			unit: "Layanan",
			unitAllowsDecimal: false,
			isPriorityNational: false,
			version: 1,
			status: "active" as const,
			monthlyTargetsJson: ro1Targets,
			submittedAt: new Date("2026-01-15T08:00:00Z"),
			createdBy: userId,
		},
		{
			organizationId: orgId,
			fiscalYearId: fiscalYearId,
			roCode: "5241.BBA.002",
			roName: "Pembangunan Fasilitas Sarana Gedung Kantor",
			volumeDipa: "1",
			unit: "Gedung",
			unitAllowsDecimal: false,
			isPriorityNational: true,
			version: 1,
			status: "active" as const,
			monthlyTargetsJson: ro2Targets,
			submittedAt: new Date("2026-01-15T08:00:00Z"),
			createdBy: userId,
		},
		{
			organizationId: orgId,
			fiscalYearId: fiscalYearId,
			roCode: "5241.CCA.003",
			roName: "Pengelolaan Data dan Evaluasi Kinerja Anggaran",
			volumeDipa: "4",
			unit: "Laporan",
			unitAllowsDecimal: false,
			isPriorityNational: false,
			version: 1,
			status: "active" as const,
			monthlyTargetsJson: ro3Targets,
			submittedAt: new Date("2026-01-15T08:00:00Z"),
			createdBy: userId,
		},
	];

	for (const tp of targetPlansData) {
		await db
			.insert(outputTargetPlans)
			.values(tp)
			.onConflictDoNothing();
	}

	// 13. RO Budget Realizations (PPA Level RO - Jan to Sep 2026)
	console.log("  -> Seeding RO Budget Realizations (PPA Jan - Sep 2026)...");
	const budgetRealizationsData: Array<{
		organizationId: string;
		fiscalYearId: string;
		roCode: string;
		month: number;
		budgetAmountRo: string;
		realizedAmountMonthly: string;
		ppaMonthly: string;
		realizedAmountCumulative: string;
		ppaCumulative: string;
		sourceType: string;
		verificationStatus: string;
	}> = [];

	for (let m = 1; m <= 9; m++) {
		// RO 1: Layanan Perkantoran (Total Pagu: 120jt)
		const ro1RealMonthly = 10000000;
		const ro1RealCum = ro1RealMonthly * m;
		const ro1PpaMonthly = (10000000 / 120000000) * 100;
		const ro1PpaCum = (ro1RealCum / 120000000) * 100;

		budgetRealizationsData.push({
			organizationId: orgId,
			fiscalYearId: fiscalYearId,
			roCode: "5241.AAA.001",
			month: m,
			budgetAmountRo: "120000000",
			realizedAmountMonthly: ro1RealMonthly.toString(),
			ppaMonthly: ro1PpaMonthly.toFixed(4),
			realizedAmountCumulative: ro1RealCum.toString(),
			ppaCumulative: ro1PpaCum.toFixed(4),
			sourceType: "import_omspan",
			verificationStatus: "verified",
		});

		// RO 2: Pembangunan Gedung (Total Pagu: 500jt)
		const ro2TargetPercent = ro2PcroDist[m - 1];
		const ro2RealMonthly = (ro2TargetPercent / 100) * 500000000;
		let ro2CumPcroVal = 0;
		for (let i = 0; i < m; i++) ro2CumPcroVal += ro2PcroDist[i];
		const ro2RealCum = (ro2CumPcroVal / 100) * 500000000;

		budgetRealizationsData.push({
			organizationId: orgId,
			fiscalYearId: fiscalYearId,
			roCode: "5241.BBA.002",
			month: m,
			budgetAmountRo: "500000000",
			realizedAmountMonthly: ro2RealMonthly.toString(),
			ppaMonthly: ro2TargetPercent.toFixed(4),
			realizedAmountCumulative: ro2RealCum.toString(),
			ppaCumulative: ro2CumPcroVal.toFixed(4),
			sourceType: "import_omspan",
			verificationStatus: "verified",
		});

		// RO 3: Pengelolaan Data (Total Pagu: 60jt)
		const isQEnd = m % 3 === 0;
		const ro3RealMonthly = isQEnd ? 15000000 : 0;
		const ro3RealCum = Math.floor(m / 3) * 15000000;
		const ro3PpaMonthly = isQEnd ? 25.0 : 0.0;
		const ro3PpaCum = Math.floor(m / 3) * 25.0;

		budgetRealizationsData.push({
			organizationId: orgId,
			fiscalYearId: fiscalYearId,
			roCode: "5241.CCA.003",
			month: m,
			budgetAmountRo: "60000000",
			realizedAmountMonthly: ro3RealMonthly.toString(),
			ppaMonthly: ro3PpaMonthly.toFixed(4),
			realizedAmountCumulative: ro3RealCum.toString(),
			ppaCumulative: ro3PpaCum.toFixed(4),
			sourceType: "import_omspan",
			verificationStatus: "verified",
		});
	}

	for (const br of budgetRealizationsData) {
		await db
			.insert(roBudgetRealizations)
			.values(br)
			.onConflictDoUpdate({
				target: [
					roBudgetRealizations.fiscalYearId,
					roBudgetRealizations.roCode,
					roBudgetRealizations.month,
				],
				set: {
					budgetAmountRo: br.budgetAmountRo,
					realizedAmountMonthly: br.realizedAmountMonthly,
					ppaMonthly: br.ppaMonthly,
					realizedAmountCumulative: br.realizedAmountCumulative,
					ppaCumulative: br.ppaCumulative,
					sourceType: br.sourceType,
					verificationStatus: br.verificationStatus,
					updatedAt: new Date(),
				},
			});
	}

	// 14. Monthly Output Reports (Realisasi Kinerja Jan - Sep 2026)
	console.log("  -> Seeding Output Reports (Realisasi Jan - Sep 2026)...");
	await db.delete(outputReports).where(eq(outputReports.fiscalYearId, fiscalYearId));
	const outputReportsData: Array<{
		organizationId: string;
		fiscalYearId: string;
		roCode: string;
		roName: string;
		month: number;
		volumeDipa: string;
		rvro: string;
		pcro: string;
		tpcro: string;
		rvroIncremental: string;
		pcroIncremental: string;
		reportedAt: Date;
		confirmed: boolean;
		confirmedAt?: Date;
		status: "confirmed" | "submitted";
		evidenceDocumentUrl?: string;
		achievementReference?: string;
		createdBy: string;
	}> = [];

	for (let m = 1; m <= 9; m++) {
		const reportMonthIso = String(m + 1).padStart(2, "0");
		const reportDate = new Date(`2026-${reportMonthIso}-04T08:30:00Z`);

		// RO 1
		const ro1CumPcro = Math.min(100, Math.round(m * 8.333 * 100) / 100);
		outputReportsData.push({
			organizationId: orgId,
			fiscalYearId: fiscalYearId,
			roCode: "5241.AAA.001",
			roName: "Layanan Perkantoran dan Operasional Satker",
			month: m,
			volumeDipa: "12",
			rvro: String(m),
			pcro: ro1CumPcro.toFixed(2),
			tpcro: ro1CumPcro.toFixed(2),
			rvroIncremental: "1",
			pcroIncremental: "8.33",
			reportedAt: reportDate,
			confirmed: true,
			confirmedAt: reportDate,
			status: "confirmed" as const,
			evidenceDocumentUrl: `https://drive.google.com/sample-bast-ro1-m${m}`,
			achievementReference: `BAST No. 00${m}/LP/0${m}/2026`,
			createdBy: userId,
		});

		// RO 2 (Priority National)
		let ro2CumPcroVal = 0;
		for (let i = 0; i < m; i++) ro2CumPcroVal += ro2PcroDist[i];
		outputReportsData.push({
			organizationId: orgId,
			fiscalYearId: fiscalYearId,
			roCode: "5241.BBA.002",
			roName: "Pembangunan Fasilitas Sarana Gedung Kantor",
			month: m,
			volumeDipa: "1",
			rvro: m === 12 ? "1" : "0",
			pcro: ro2CumPcroVal.toFixed(2),
			tpcro: ro2CumPcroVal.toFixed(2),
			rvroIncremental: "0",
			pcroIncremental: ro2PcroDist[m - 1].toFixed(2),
			reportedAt: reportDate,
			confirmed: true,
			confirmedAt: reportDate,
			status: "confirmed" as const,
			evidenceDocumentUrl: `https://drive.google.com/sample-bast-ro2-m${m}`,
			achievementReference: `Laporan Kemajuan Fisik Gedung Bulan ${m}`,
			createdBy: userId,
		});

		// RO 3
		const ro3CumPcro = Math.floor(m / 3) * 25;
		const ro3CumRvro = Math.floor(m / 3);
		const isQEnd = m % 3 === 0;
		outputReportsData.push({
			organizationId: orgId,
			fiscalYearId: fiscalYearId,
			roCode: "5241.CCA.003",
			roName: "Pengelolaan Data dan Evaluasi Kinerja Anggaran",
			month: m,
			volumeDipa: "4",
			rvro: String(ro3CumRvro),
			pcro: ro3CumPcro.toFixed(2),
			tpcro: ro3CumPcro.toFixed(2),
			rvroIncremental: isQEnd ? "1" : "0",
			pcroIncremental: isQEnd ? "25.00" : "0.00",
			reportedAt: reportDate,
			confirmed: true,
			confirmedAt: reportDate,
			status: "confirmed" as const,
			evidenceDocumentUrl: `https://drive.google.com/sample-laporan-m${m}`,
			achievementReference: `Laporan Pengelolaan Data Bulan ${m}`,
			createdBy: userId,
		});
	}

	for (const rep of outputReportsData) {
		await db
			.insert(outputReports)
			.values(rep)
			.onConflictDoNothing();
	}

	// 15. Budgets (Pagu DIPA 51, 52, 53)
	console.log("  -> Seeding Budgets (Pagu DIPA)...");
	await db.delete(budgets).where(eq(budgets.fiscalYearId, fiscalYearId));
	await db.insert(budgets).values([
		{
			fiscalYearId: fiscalYearId,
			accountCode: "51",
			amount: "1200000000", // 1.2 Milyar
			effectiveAt: "2026-01-01",
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			accountCode: "52",
			amount: "800000000", // 800 Juta
			effectiveAt: "2026-01-01",
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			accountCode: "53",
			amount: "500000000", // 500 Juta
			effectiveAt: "2026-01-01",
			createdBy: userId,
		},
	]);

	// 16. DIPA Revisions
	console.log("  -> Seeding DIPA Revisions...");
	await db.delete(dipaRevisions).where(eq(dipaRevisions.fiscalYearId, fiscalYearId));
	await db.insert(dipaRevisions).values([
		{
			fiscalYearId: fiscalYearId,
			revisionDate: "2026-02-15",
			revisionCode: "DIPA-01",
			paguBefore: "2500000000",
			paguAfter: "2500000000",
			notes: "Pergeseran pagu operasional internal TW I",
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			revisionDate: "2026-05-20",
			revisionCode: "DIPA-02",
			paguBefore: "2500000000",
			paguAfter: "2500000000",
			notes: "Revisi administratif hal III TW II",
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			revisionDate: "2026-08-15",
			revisionCode: "DIPA-03",
			paguBefore: "2500000000",
			paguAfter: "2500000000",
			notes: "Revisi administratif hal III TW III",
			createdBy: userId,
		},
	]);

	// 17. RPD Lines & Realizations (12 Months)
	console.log("  -> Seeding RPD Lines & Realizations...");
	await db.delete(rpdLines).where(eq(rpdLines.fiscalYearId, fiscalYearId));
	await db.delete(realizations).where(eq(realizations.fiscalYearId, fiscalYearId));

	const rpdEntries: Array<{
		fiscalYearId: string;
		month: number;
		accountCode: string;
		amount: string;
		createdBy: string;
	}> = [];
	const realEntries: Array<{
		fiscalYearId: string;
		month: number;
		accountCode: string;
		amount: string;
		createdBy: string;
	}> = [];

	for (let m = 1; m <= 12; m++) {
		// Akun 51: Rp 100jt / bln
		rpdEntries.push({
			fiscalYearId: fiscalYearId,
			month: m,
			accountCode: "51",
			amount: "100000000",
			createdBy: userId,
		});
		// Akun 52: Rp 66.6jt / bln
		rpdEntries.push({
			fiscalYearId: fiscalYearId,
			month: m,
			accountCode: "52",
			amount: "66666666",
			createdBy: userId,
		});
		// Akun 53: Rp 41.6jt / bln
		rpdEntries.push({
			fiscalYearId: fiscalYearId,
			month: m,
			accountCode: "53",
			amount: "41666666",
			createdBy: userId,
		});

		// Realizations for elapsed months (1 to 9)
		if (m <= 9) {
			realEntries.push({
				fiscalYearId: fiscalYearId,
				month: m,
				accountCode: "51",
				amount: (98000000 + ((m * 370000) % 3000000)).toString(),
				createdBy: userId,
			});
			realEntries.push({
				fiscalYearId: fiscalYearId,
				month: m,
				accountCode: "52",
				amount: (65000000 + ((m * 290000) % 2500000)).toString(),
				createdBy: userId,
			});
			realEntries.push({
				fiscalYearId: fiscalYearId,
				month: m,
				accountCode: "53",
				amount: (40500000 + ((m * 410000) % 2000000)).toString(),
				createdBy: userId,
			});
		}
	}

	await db.insert(rpdLines).values(rpdEntries);
	await db.insert(realizations).values(realEntries);

	// 18. Contracts & SPM-LS (Q1 - Q3 2026)
	console.log("  -> Seeding Contracts & SPM-LS (Q1 - Q3 2026)...");
	await db.delete(contracts).where(eq(contracts.fiscalYearId, fiscalYearId));
	const seededContracts = await db
		.insert(contracts)
		.values([
			{
				fiscalYearId: fiscalYearId,
				contractNumber: "KTR-001/PRA-DIPA/2026",
				accountCode: "53",
				value: "150000000",
				signedAt: "2026-01-10",
				paymentType: "sekaligus" as const,
				sp2dAt: "2026-01-22",
				createdBy: userId,
			},
			{
				fiscalYearId: fiscalYearId,
				contractNumber: "KTR-002/MODAL-TW1/2026",
				accountCode: "53",
				value: "180000000",
				signedAt: "2026-02-12",
				paymentType: "sekaligus" as const,
				sp2dAt: "2026-02-24",
				createdBy: userId,
			},
			{
				fiscalYearId: fiscalYearId,
				contractNumber: "KTR-003/BARANG-TW2/2026",
				accountCode: "52",
				value: "80000000",
				signedAt: "2026-05-15",
				paymentType: "sekaligus" as const,
				sp2dAt: "2026-05-28",
				createdBy: userId,
			},
			{
				fiscalYearId: fiscalYearId,
				contractNumber: "KTR-004/MODAL-TW3/2026",
				accountCode: "53",
				value: "120000000",
				signedAt: "2026-07-10",
				paymentType: "sekaligus" as const,
				sp2dAt: "2026-07-25",
				createdBy: userId,
			},
		])
		.returning();

	await db.delete(spmLs).where(eq(spmLs.fiscalYearId, fiscalYearId));
	await db.insert(spmLs).values([
		{
			fiscalYearId: fiscalYearId,
			contractId: seededContracts[0].id,
			referenceNumber: "SPM-LS-001/01/2026",
			bastBappDate: "2026-01-12",
			receivedAtKppn: "2026-01-18",
			isPegawai: false,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			contractId: seededContracts[1].id,
			referenceNumber: "SPM-LS-002/02/2026",
			bastBappDate: "2026-02-15",
			receivedAtKppn: "2026-02-20",
			isPegawai: false,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			contractId: seededContracts[2].id,
			referenceNumber: "SPM-LS-003/05/2026",
			bastBappDate: "2026-05-18",
			receivedAtKppn: "2026-05-24",
			isPegawai: false,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			contractId: seededContracts[3].id,
			referenceNumber: "SPM-LS-004/07/2026",
			bastBappDate: "2026-07-15",
			receivedAtKppn: "2026-07-20",
			isPegawai: false,
			createdBy: userId,
		},
	]);

	// 19. UP/TUP Transactions & KKP (Jan - Sep 2026)
	console.log("  -> Seeding UP/TUP & KKP Transactions...");
	await db
		.delete(upTupTransactions)
		.where(eq(upTupTransactions.fiscalYearId, fiscalYearId));

	await db.insert(upTupTransactions).values([
		{
			fiscalYearId: fiscalYearId,
			type: "UP" as const,
			amount: "50000000",
			sp2dAt: "2026-01-08",
			isSettled: false,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			type: "GUP" as const,
			amount: "42000000",
			sp2dAt: "2026-02-10",
			referenceSp2dAt: "2026-01-08",
			isSettled: true,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			type: "GUP" as const,
			amount: "45000000",
			sp2dAt: "2026-03-12",
			referenceSp2dAt: "2026-02-10",
			isSettled: true,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			type: "GUP" as const,
			amount: "40000000",
			sp2dAt: "2026-04-14",
			referenceSp2dAt: "2026-03-12",
			isSettled: true,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			type: "GUP" as const,
			amount: "43000000",
			sp2dAt: "2026-05-15",
			referenceSp2dAt: "2026-04-14",
			isSettled: true,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			type: "GUP" as const,
			amount: "46000000",
			sp2dAt: "2026-06-16",
			referenceSp2dAt: "2026-05-15",
			isSettled: true,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			type: "GUP" as const,
			amount: "41000000",
			sp2dAt: "2026-07-15",
			referenceSp2dAt: "2026-06-16",
			isSettled: true,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			type: "GUP" as const,
			amount: "44000000",
			sp2dAt: "2026-08-14",
			referenceSp2dAt: "2026-07-15",
			isSettled: true,
			createdBy: userId,
		},
		{
			fiscalYearId: fiscalYearId,
			type: "GUP" as const,
			amount: "45000000",
			sp2dAt: "2026-09-15",
			referenceSp2dAt: "2026-08-14",
			isSettled: true,
			createdBy: userId,
		},
	]);

	await db.delete(kkpUsages).where(eq(kkpUsages.fiscalYearId, fiscalYearId));
	const kkpEntries = Array.from({ length: 9 }, (_, i) => ({
		fiscalYearId: fiscalYearId,
		month: i + 1,
		amount: "10000000",
		usageDate: `2026-0${i + 1}-10`,
		createdBy: userId,
	}));
	await db.insert(kkpUsages).values(kkpEntries);
}
