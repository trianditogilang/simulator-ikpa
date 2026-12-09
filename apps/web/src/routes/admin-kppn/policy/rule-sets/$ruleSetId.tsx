import type { RuleSetConfig } from "@simulator-ikpa/ikpa-engine";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, Lock, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { RuleSetPublishDialog } from "@/components/admin/rule-set-publish-dialog";
import { AdminShell } from "@/components/layout/admin-shell";
import {
	type ConfigKey,
	diffRuleSetConfigs,
	labelOf,
	RULE_SET_SECTIONS,
	setAtPath,
	validateRuleSetConfig,
} from "@/lib/rule-set-editor";
import {
	fetchAdminRuleSet,
	publishRuleSet,
	retireRuleSet,
	saveRuleSetDraft,
} from "@/services/admin-policy-service";

export const Route = createFileRoute("/admin-kppn/policy/rule-sets/$ruleSetId")({
	loader: ({ params }) => fetchAdminRuleSet(params.ruleSetId),
	component: AdminRuleSetEditorPage,
});

type Path = Array<string | number>;
type OnChange = (path: Path, value: unknown) => void;

const inputClass =
	"w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-surface-muted disabled:text-muted-foreground";

function errorMessage(e: unknown, fallback: string) {
	return e instanceof Error && e.message ? e.message : fallback;
}

function AdminRuleSetEditorPage() {
	const { ruleSet, active } = Route.useLoaderData();
	const router = useRouter();
	const readOnly = ruleSet.status !== "draft";

	const [config, setConfig] = useState<RuleSetConfig>(ruleSet.configJson);
	const [meta, setMeta] = useState({
		sourceRegulation: ruleSet.sourceRegulation,
		changeNotes: ruleSet.changeNotes,
		effectiveFrom: ruleSet.effectiveFrom,
	});
	const [tab, setTab] = useState(RULE_SET_SECTIONS[0].id);
	const [busy, setBusy] = useState(false);
	const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
	const [publishOpen, setPublishOpen] = useState(false);

	const issues = useMemo(() => validateRuleSetConfig(config), [config]);
	const changes = useMemo(
		() => (active ? diffRuleSetConfigs(active.configJson, config) : []),
		[active, config],
	);
	const section = RULE_SET_SECTIONS.find((s) => s.id === tab) ?? RULE_SET_SECTIONS[0];
	const onChange: OnChange = (path, value) => setConfig((c) => setAtPath(c, path, value));
	const metaComplete = Boolean(meta.sourceRegulation.trim() && meta.changeNotes.trim() && meta.effectiveFrom);

	const save = async () => {
		await saveRuleSetDraft({ ruleSetId: ruleSet.id, ...meta, configJson: config });
	};

	const run = async (action: () => Promise<string>, fallback: string) => {
		setBusy(true);
		setNotice(null);
		try {
			const text = await action();
			setNotice({ error: false, text });
			await router.invalidate();
		} catch (e) {
			setNotice({ error: true, text: errorMessage(e, fallback) });
		} finally {
			setBusy(false);
		}
	};

	return (
		<AdminShell currentPath="/admin-kppn/policy/rule-sets">
			<div className="space-y-5">
				<Link
					to="/admin-kppn/policy/rule-sets"
					className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
				>
					<ArrowLeft className="size-3.5" /> Kembali ke daftar rule set
				</Link>

				<div className="flex flex-wrap items-start justify-between gap-3">
					<div>
						<h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
							Rule Set {ruleSet.version} · TA {ruleSet.year}
						</h1>
						<p className="text-xs text-muted-foreground">
							Status: <strong className="text-foreground">{ruleSet.status}</strong>
							{readOnly && " — hanya baca. Perubahan dibuat sebagai versi baru."}
						</p>
					</div>
					<div className="flex flex-wrap gap-2">
						{!readOnly && (
							<>
								<button
									type="button"
									disabled={busy || !metaComplete}
									onClick={() => run(async () => {
										await save();
										return "Draft tersimpan.";
									}, "Gagal menyimpan draft.")}
									className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted disabled:opacity-60"
								>
									Simpan draft
								</button>
								<button
									type="button"
									disabled={busy || issues.length > 0 || !metaComplete}
									onClick={() => setPublishOpen(true)}
									className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
								>
									Publish
								</button>
							</>
						)}
						{ruleSet.status === "published" && (
							<button
								type="button"
								disabled={busy}
								onClick={() =>
									run(async () => {
										await retireRuleSet(ruleSet.id);
										return "Rule set diarsipkan.";
									}, "Gagal mengarsipkan rule set.")
								}
								className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted disabled:opacity-60"
							>
								Retire
							</button>
						)}
					</div>
				</div>

				{notice && (
					<div
						role={notice.error ? "alert" : "status"}
						className={`rounded-lg p-3 text-xs ${notice.error ? "bg-danger/10 text-danger" : "bg-success/10 text-success"}`}
					>
						{notice.text}
					</div>
				)}

				<div className="grid gap-3 rounded-xl border border-border/80 bg-surface p-4 sm:grid-cols-3">
					<label className="space-y-1 text-xs font-medium text-foreground">
						Sumber regulasi (nomor surat)
						<input
							className={inputClass}
							disabled={readOnly}
							value={meta.sourceRegulation}
							onChange={(e) => setMeta({ ...meta, sourceRegulation: e.target.value })}
						/>
					</label>
					<label className="space-y-1 text-xs font-medium text-foreground">
						Tanggal efektif surat
						<input
							type="date"
							className={inputClass}
							disabled={readOnly}
							value={meta.effectiveFrom}
							onChange={(e) => setMeta({ ...meta, effectiveFrom: e.target.value })}
						/>
					</label>
					<label className="space-y-1 text-xs font-medium text-foreground sm:col-span-3">
						Catatan perubahan
						<textarea
							rows={2}
							className={inputClass}
							disabled={readOnly}
							value={meta.changeNotes}
							onChange={(e) => setMeta({ ...meta, changeNotes: e.target.value })}
						/>
					</label>
				</div>

				<div role="tablist" className="flex flex-wrap gap-1 border-b border-border/80">
					{RULE_SET_SECTIONS.map((s) => {
						const count = issues.filter((i) => i.section === s.id).length;
						return (
							<button
								key={s.id}
								type="button"
								role="tab"
								aria-selected={tab === s.id}
								onClick={() => setTab(s.id)}
								className={`-mb-px rounded-t-lg border-b-2 px-3 py-2 text-xs font-semibold ${
									tab === s.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
								}`}
							>
								{s.label}
								{count > 0 && (
									<span className="ml-1.5 rounded-full bg-danger/10 px-1.5 text-[10px] text-danger">{count}</span>
								)}
							</button>
						);
					})}
				</div>

				{issues.filter((i) => i.section === section.id).length > 0 && (
					<ul className="space-y-1 rounded-lg bg-danger/10 p-3 text-xs text-danger">
						{issues
							.filter((i) => i.section === section.id)
							.map((i) => (
								<li key={i.message} className="flex items-start gap-1.5">
									<AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {i.message}
								</li>
							))}
					</ul>
				)}

				<div className="space-y-5 rounded-xl border border-border/80 bg-surface p-4">
					{section.keys.map((key) => (
						<ConfigBlock key={key} name={key} value={config[key]} readOnly={readOnly} onChange={onChange} />
					))}
				</div>

				{active && (
					<div className="rounded-xl border border-border/80 bg-surface p-4">
						<h2 className="text-sm font-semibold text-foreground">
							Perubahan dibanding versi aktif {active.version} ({changes.length})
						</h2>
						{changes.length === 0 ? (
							<p className="mt-1 text-xs text-muted-foreground">Belum ada nilai yang berubah.</p>
						) : (
							<ul className="mt-2 space-y-1 text-xs">
								{changes.map((c) => (
									<li key={c.label} className="text-muted-foreground">
										<span className="text-foreground">{c.label}</span>: {c.from} → <strong className="text-foreground">{c.to}</strong>
									</li>
								))}
							</ul>
						)}
					</div>
				)}
			</div>

			<RuleSetPublishDialog
				isOpen={publishOpen}
				onClose={() => setPublishOpen(false)}
				busy={busy}
				version={ruleSet.version}
				effectiveFrom={meta.effectiveFrom}
				activeVersion={active?.version ?? null}
				changeCount={changes.length}
				onConfirmPublish={() =>
					run(async () => {
						await save();
						const r = await publishRuleSet(ruleSet.id);
						setPublishOpen(false);
						return `Rule set ${ruleSet.version} dipublish. ${r.fiscalYearsMoved} tahun anggaran satker dipindah${
							r.retiredVersions.length ? `; versi ${r.retiredVersions.join(", ")} diarsipkan` : ""
						}.`;
					}, "Gagal mempublish rule set.")
				}
			/>
		</AdminShell>
	);
}

/** Editor generik: daftar angka, matriks, tabel baris, atau daftar teks, mengikuti bentuk nilainya. */
function ConfigBlock({
	name,
	value,
	readOnly,
	onChange,
}: {
	name: ConfigKey;
	value: unknown;
	readOnly: boolean;
	onChange: OnChange;
}) {
	const title = <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{labelOf(name)}</h3>;

	if (Array.isArray(value) && value.every((v) => typeof v === "string")) {
		return (
			<div>
				{title}
				<textarea
					rows={Math.min(Math.max(value.length, 3), 12)}
					className={inputClass}
					disabled={readOnly}
					value={value.join("\n")}
					onChange={(e) => onChange([name], e.target.value.split("\n").map((l) => l.trim()).filter(Boolean))}
				/>
				<p className="mt-1 text-[11px] text-muted-foreground">Satu isian per baris.</p>
			</div>
		);
	}

	if (Array.isArray(value)) {
		const rows = value as Array<Record<string, unknown>>;
		const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
		return (
			<div>
				{title}
				<div className="overflow-x-auto">
					<table className="w-full text-left text-xs">
						<thead>
							<tr className="text-muted-foreground">
								{columns.map((c) => (
									<th key={c} className="px-2 py-1 font-semibold">
										{labelOf(c)}
									</th>
								))}
								{!readOnly && <th className="w-8" />}
							</tr>
						</thead>
						<tbody>
							{rows.map((row, i) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: bucket rows have no id
								<tr key={i}>
									{columns.map((c) => (
										<td key={c} className="px-1 py-1">
											<ValueInput
												value={row[c]}
												readOnly={readOnly}
												ariaLabel={`${labelOf(name)} baris ${i + 1} ${labelOf(c)}`}
												onChange={(v) => onChange([name, i, c], v)}
											/>
										</td>
									))}
									{!readOnly && (
										<td>
											<button
												type="button"
												aria-label={`Hapus baris ${i + 1}`}
												onClick={() => onChange([name], rows.filter((_, j) => j !== i))}
												className="rounded p-1 text-muted-foreground hover:bg-danger/10 hover:text-danger"
											>
												<Trash2 className="size-3.5" />
											</button>
										</td>
									)}
								</tr>
							))}
						</tbody>
					</table>
				</div>
				{!readOnly && (
					<button
						type="button"
						onClick={() => onChange([name], [...rows, { ...rows[rows.length - 1] }])}
						className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"
					>
						<Plus className="size-3.5" /> Tambah baris
					</button>
				)}
			</div>
		);
	}

	const entries = Object.entries((value ?? {}) as Record<string, unknown>);
	if (entries.some(([, v]) => v && typeof v === "object")) {
		const columns = [...new Set(entries.flatMap(([, v]) => Object.keys(v as object)))];
		return (
			<div>
				{title}
				<div className="overflow-x-auto">
					<table className="w-full text-left text-xs">
						<thead>
							<tr className="text-muted-foreground">
								<th className="px-2 py-1" />
								{columns.map((c) => (
									<th key={c} className="px-2 py-1 font-semibold">
										{labelOf(c)}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{entries.map(([rowKey, row]) => (
								<tr key={rowKey}>
									<td className="px-2 py-1 font-medium text-foreground">{labelOf(rowKey)}</td>
									{columns.map((c) => (
										<td key={c} className="px-1 py-1">
											<ValueInput
												value={(row as Record<string, unknown>)[c]}
												readOnly={readOnly}
												ariaLabel={`${labelOf(rowKey)} ${labelOf(c)}`}
												onChange={(v) => onChange([name, rowKey, c], v)}
											/>
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</div>
		);
	}

	const sum = entries.every(([, v]) => typeof v === "string" && v !== "" && !Number.isNaN(Number(v)))
		? entries.reduce((acc, [, v]) => acc + Number(v), 0)
		: null;
	return (
		<div>
			{title}
			<div className="grid gap-2 sm:grid-cols-2">
				{entries.map(([k, v]) => (
					<div key={k} className="flex items-center justify-between gap-3 text-xs text-foreground">
						<span>{labelOf(k)}</span>
						<span className="w-32">
							{k === "mode" ? (
								<select
									aria-label={labelOf(k)}
									className={inputClass}
									disabled={readOnly}
									value={String(v)}
									onChange={(e) => onChange([name, k], e.target.value)}
								>
									{["half_up", "half_down", "down", "up"].map((m) => (
										<option key={m} value={m}>
											{m}
										</option>
									))}
								</select>
							) : (
								<ValueInput value={v} readOnly={readOnly} ariaLabel={labelOf(k)} onChange={(nv) => onChange([name, k], nv)} />
							)}
						</span>
					</div>
				))}
			</div>
			{sum !== null && (name === "weights" || name === "contractualWeights") && (
				<p className={`mt-2 text-xs font-semibold ${Math.abs(sum - 100) < 0.0001 ? "text-success" : "text-danger"}`}>
					Total: {Number(sum.toFixed(4))}
					{Math.abs(sum - 100) < 0.0001 ? "" : " (harus 100)"}
				</p>
			)}
		</div>
	);
}

/** Angka disimpan sebagai string desimal; kolom bertipe number (kategori, desimal) tetap number. */
function ValueInput({
	value,
	readOnly,
	ariaLabel,
	onChange,
}: {
	value: unknown;
	readOnly: boolean;
	ariaLabel: string;
	onChange: (value: unknown) => void;
}) {
	if (readOnly) {
		return (
			<span className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-foreground">
				{String(value ?? "—")}
				<Lock className="size-3 text-muted-foreground" aria-hidden />
			</span>
		);
	}
	const isNumber = typeof value === "number";
	const numeric = isNumber || /^-?[\d.,]*$/.test(String(value ?? ""));
	return (
		<input
			aria-label={ariaLabel}
			inputMode={numeric ? "decimal" : undefined}
			className={inputClass}
			value={value === undefined || value === null ? "" : String(value)}
			onChange={(e) => {
				// Koma desimal gaya Indonesia diterima untuk kolom angka.
				const raw = numeric ? e.target.value.replace(",", ".") : e.target.value;
				onChange(isNumber ? (raw === "" ? 0 : Number(raw)) : raw);
			}}
		/>
	);
}
