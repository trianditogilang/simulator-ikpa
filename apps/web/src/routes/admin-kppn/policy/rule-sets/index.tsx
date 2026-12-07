import { createFileRoute } from "@tanstack/react-router";
import { Info, Scale } from "lucide-react";
import { RuleSetVersions } from "@/components/admin/rule-set-versions";
import { AdminShell } from "@/components/layout/admin-shell";
import { formatDate } from "@/lib/format";
import { fetchAdminRuleSets } from "@/services/admin-policy-service";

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

				{/* ponytail: UAT-06, read-only until the owner decides on a draft/publish/retire UI;
				    the server functions (createRuleSetDraftFn, publishRuleSetFn, retireRuleSetFn) exist. */}
				<div className="flex items-start gap-2 rounded-lg bg-surface-muted/50 p-3 text-xs text-muted-foreground">
					<Info className="mt-0.5 size-4 shrink-0 text-primary" />
					<p>
						Pembuatan draft, publikasi, dan pengarsipan rule set belum tersedia di halaman ini.
					</p>
				</div>
			</div>
		</AdminShell>
	);
}
