import {
	type RuleSetConfig,
	ruleSetConfigSchema,
	validateInvariants,
} from "@simulator-ikpa/ikpa-engine";

export type ConfigKey = keyof RuleSetConfig;

/** Tab editor → bagian konfigurasi yang dicakup. */
export const RULE_SET_SECTIONS: Array<{ id: string; label: string; keys: ConfigKey[] }> = [
	{ id: "weights", label: "Bobot Indikator", keys: ["weights"] },
	{ id: "absorption", label: "Penyerapan", keys: ["absorptionTargets"] },
	{ id: "dipa", label: "Revisi DIPA", keys: ["dipaRevisionBuckets", "revisionEligibilityCodes"] },
	{ id: "contractual", label: "Kontraktual", keys: ["contractualWeights", "contractualDistributionBuckets"] },
	{ id: "kkp", label: "UP/TUP-KKP", keys: ["kkpTargets"] },
	{ id: "dispensation", label: "Dispensasi", keys: ["dispensationBuckets"] },
	{ id: "other", label: "Lainnya", keys: ["rounding", "assumptionWarnings"] },
];

export const KEY_LABELS: Record<string, string> = {
	weights: "Bobot indikator (%)",
	absorptionTargets: "Target penyerapan kumulatif (%)",
	dipaRevisionBuckets: "Nilai per jumlah revisi",
	revisionEligibilityCodes: "Kode revisi yang dinilai",
	contractualWeights: "Bobot komponen kontraktual (%)",
	contractualDistributionBuckets: "Nilai distribusi kontrak",
	kkpTargets: "Target penggunaan KKP kumulatif (%)",
	dispensationBuckets: "Pengurang dispensasi SPM",
	rounding: "Pembulatan",
	assumptionWarnings: "Catatan asumsi",
	// weights
	dipa_revision: "Revisi DIPA",
	rpd_deviation: "Deviasi Halaman III DIPA",
	budget_absorption: "Penyerapan Anggaran",
	contractual: "Belanja Kontraktual",
	invoice_timeliness: "Penyelesaian Tagihan",
	up_tup: "Pengelolaan UP/TUP",
	output_achievement: "Capaian Output",
	// absorptionTargets
	"51": "Belanja Pegawai (51)",
	"52": "Belanja Barang (52)",
	"53": "Belanja Modal (53)",
	"57": "Belanja Bansos (57)",
	// contractualWeights
	earlyProcurement: "Kontrak dini",
	acceleration53: "Akselerasi kontrak 53",
	distribution: "Distribusi kontrak",
	// bucket columns
	min: "Dari",
	max: "Sampai",
	score: "Nilai",
	minRatio: "Rasio dari (‰)",
	maxRatio: "Rasio sampai (‰)",
	deduction: "Pengurang",
	category: "Kategori",
	label: "Keterangan",
	mode: "Mode",
	fractionDigits: "Jumlah desimal",
};

export const QUARTER_LABELS: Record<string, string> = {
	"1": "TW I",
	"2": "TW II",
	"3": "TW III",
	"4": "TW IV",
};

export function labelOf(key: string): string {
	return KEY_LABELS[key] ?? QUARTER_LABELS[key] ?? key;
}

/** Label manusiawi untuk sebuah path, mis. ["absorptionTargets","52","1"] → "… › Belanja Barang (52) › TW I". */
export function pathLabel(path: Array<string | number>): string {
	return path.map((p) => (typeof p === "number" ? `baris ${p + 1}` : labelOf(p))).join(" › ");
}

export interface ConfigIssue {
	section: string;
	message: string;
}

function sectionOf(key: string): string {
	return RULE_SET_SECTIONS.find((s) => s.keys.includes(key as ConfigKey))?.id ?? "other";
}

function translateInvariant(path: string, message: string): string {
	const sum = /sum to 100, got (-?[\d.]+)/.exec(message);
	if (sum && path === "weights") return `Bobot indikator berjumlah ${sum[1]}, harus 100.`;
	if (sum) return `Bobot komponen kontraktual berjumlah ${sum[1]}, harus 100.`;
	if (message.startsWith("Must have exactly 7")) return "Harus ada tepat 7 bobot indikator.";
	const overlap = /between max (\S+) and min (\S+)/.exec(message);
	if (overlap)
		return `${labelOf(path)}: rentang tumpang tindih (sampai ${overlap[1]} bertemu dari ${overlap[2]}).`;
	if (path.startsWith("absorptionTargets")) return `${pathLabel(path.split("."))} belum diisi.`;
	return `${pathLabel(path.split("."))}: ${message}`;
}

/** Validasi yang sama dengan publish di server, dengan pesan bahasa Indonesia per tab. */
export function validateRuleSetConfig(config: unknown): ConfigIssue[] {
	const parsed = ruleSetConfigSchema.safeParse(config);
	if (!parsed.success) {
		return parsed.error.issues.map((issue) => ({
			section: sectionOf(String(issue.path[0] ?? "")),
			message: `${pathLabel(issue.path.map((p) => (typeof p === "number" ? p : String(p))))}: ${
				issue.message === "Expected a decimal string"
					? "harus berupa angka (pakai titik untuk desimal)"
					: issue.message
			}`,
		}));
	}
	return validateInvariants(parsed.data).map((e) => ({
		section: sectionOf(e.path.split(".")[0]),
		message: translateInvariant(e.path, e.message),
	}));
}

export interface ConfigChange {
	label: string;
	from: string;
	to: string;
}

function leaves(value: unknown, path: Array<string | number>, out: Map<string, { path: Array<string | number>; value: string }>) {
	if (Array.isArray(value)) {
		for (const [i, v] of value.entries()) leaves(v, [...path, i], out);
	}
	else if (value && typeof value === "object")
		for (const [k, v] of Object.entries(value)) leaves(v, [...path, k], out);
	else out.set(JSON.stringify(path), { path, value: value === undefined ? "" : String(value) });
}

/** Ringkasan perubahan per nilai antara versi aktif dan draft. */
export function diffRuleSetConfigs(before: unknown, after: unknown): ConfigChange[] {
	const a = new Map<string, { path: Array<string | number>; value: string }>();
	const b = new Map<string, { path: Array<string | number>; value: string }>();
	leaves(before, [], a);
	leaves(after, [], b);
	const changes: ConfigChange[] = [];
	for (const key of new Set([...a.keys(), ...b.keys()])) {
		const from = a.get(key);
		const to = b.get(key);
		if (from?.value === to?.value) continue;
		changes.push({
			label: pathLabel((to ?? from)?.path ?? []),
			from: from ? from.value || "(kosong)" : "(tidak ada)",
			to: to ? to.value || "(kosong)" : "(dihapus)",
		});
	}
	return changes;
}

/** Salinan konfigurasi dengan satu nilai diganti pada `path`. */
export function setAtPath<T>(root: T, path: Array<string | number>, value: unknown): T {
	if (path.length === 0) return value as T;
	const [head, ...rest] = path;
	const base = (root ?? (typeof head === "number" ? [] : {})) as Record<string | number, unknown>;
	const copy = (Array.isArray(base) ? [...base] : { ...base }) as Record<string | number, unknown>;
	copy[head] = setAtPath(base[head], rest, value);
	return copy as T;
}
