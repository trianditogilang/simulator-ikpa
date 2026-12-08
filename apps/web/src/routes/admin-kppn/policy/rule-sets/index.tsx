import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus, Scale } from "lucide-react";
import { useState } from "react";
import { RuleSetVersions } from "@/components/admin/rule-set-versions";
import { AdminShell } from "@/components/layout/admin-shell";
import { formatDate } from "@/lib/format";
import { createRuleSet, fetchAdminRuleSets } from "@/services/admin-policy-service";

export const Route = createFileRoute("/admin-kppn/policy/rule-sets/")({
	loader: () => fetchAdminRuleSets(),
	component: AdminRuleSetsPage,
});

function AdminRuleSetsPage() {
	const { ruleSets } = Route.useLoaderData();
	const published = ruleSets.find((rs) => rs.status === "published");

	return (
		<AdminShell currentPath="/admin-kppn/policy/rule-sets">
			<div className="space-y-6">
				<div>
					<h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
						Rule Set IKPA Berversi
					</h1>
					<p className="text-xs text-muted-foreground sm:text-sm">
						Parameter, bobot indikator, dan formula penilaian IKPA yang berlaku
					</p>
				</div>

				<div className="rounded-xl border border-primary/20 bg-primary/5 p-5 shadow-xs">
					<div className="flex items-center gap-2">
						<Scale className="size-4 text-primary" />
						<span className="text-xs font-semibold uppercase tracking-wider text-primary">
							Rule Set Aktif
						</span>
					</div>
					{published ? (
						<>
							<h2 className="mt-1 text-base font-semibold text-foreground">
								Versi {published.version} — {published.sourceRegulation}
							</h2>
							<p className="text-xs text-muted-foreground">
								Berlaku efektif sejak {formatDate(published.effectiveFrom)}
							</p>
						</>
					) : (
						<p className="mt-1 text-sm font-semibold text-danger">
							Belum ada rule set berstatus published.
						</p>
					)}
				</div>

				<RuleSetVersions ruleSets={ruleSets} />

				{published && <NewVersionForm year={published.year} baseVersion={published.version} />}
			</div>
		</AdminShell>
	);
}

const fieldClass =
	"w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";

/** Versi baru selalu menyalin konfigurasi rule set aktif; Admin cukup mengubah yang disebut surat. */
function NewVersionForm({ year, baseVersion }: { year: number; baseVersion: string }) {
	const navigate = useNavigate();
	const [open, setOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [form, setForm] = useState({
		version: "",
		sourceRegulation: "",
		effectiveFrom: new Date().toISOString().slice(0, 10),
		changeNotes: "",
	});

	if (!open) {
		return (
			<button
				type="button"
				onClick={() => setOpen(true)}
				className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
			>
				<Plus className="size-4" /> Buat versi baru dari {baseVersion}
			</button>
		);
	}

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		setBusy(true);
		setError(null);
		try {
			const { ruleSetId } = await createRuleSet({ year, ...form });
			await navigate({ to: "/admin-kppn/policy/rule-sets/$ruleSetId", params: { ruleSetId } });
		} catch (err) {
			setError(err instanceof Error ? err.message : "Gagal membuat draft.");
			setBusy(false);
		}
	};

	return (
		<form onSubmit={submit} className="space-y-3 rounded-xl border border-border/80 bg-surface p-4">
			<h2 className="text-sm font-semibold text-foreground">
				Versi baru TA {year} (salinan {baseVersion})
			</h2>
			<div className="grid gap-3 sm:grid-cols-3">
				<label className="space-y-1 text-xs font-medium text-foreground">
					Versi
					<input
						required
						className={fieldClass}
						placeholder={`${year}.2`}
						value={form.version}
						onChange={(e) => setForm({ ...form, version: e.target.value })}
					/>
				</label>
				<label className="space-y-1 text-xs font-medium text-foreground">
					Sumber regulasi (nomor surat)
					<input
						required
						className={fieldClass}
						value={form.sourceRegulation}
						onChange={(e) => setForm({ ...form, sourceRegulation: e.target.value })}
					/>
				</label>
				<label className="space-y-1 text-xs font-medium text-foreground">
					Tanggal efektif surat
					<input
						required
						type="date"
						className={fieldClass}
						value={form.effectiveFrom}
						onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
					/>
				</label>
				<label className="space-y-1 text-xs font-medium text-foreground sm:col-span-3">
					Catatan perubahan
					<textarea
						required
						rows={2}
						className={fieldClass}
						value={form.changeNotes}
						onChange={(e) => setForm({ ...form, changeNotes: e.target.value })}
					/>
				</label>
			</div>
			{error && (
				<p role="alert" className="rounded-lg bg-danger/10 p-2 text-xs text-danger">
					{error}
				</p>
			)}
			<div className="flex justify-end gap-2">
				<button
					type="button"
					onClick={() => setOpen(false)}
					disabled={busy}
					className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted"
				>
					Batal
				</button>
				<button
					type="submit"
					disabled={busy}
					className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
				>
					{busy ? "Membuat…" : "Buat draft dan buka editor"}
				</button>
			</div>
		</form>
	);
}
