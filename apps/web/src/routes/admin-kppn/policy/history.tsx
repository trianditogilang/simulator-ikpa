import { createFileRoute } from "@tanstack/react-router";
import { Info, Scale } from "lucide-react";
import { RuleSetVersions } from "@/components/admin/rule-set-versions";
import { AdminShell } from "@/components/layout/admin-shell";
import { fetchAdminRuleSets } from "@/services/admin-policy-service";

export const Route = createFileRoute("/admin-kppn/policy/history")({
	loader: () => fetchAdminRuleSets(),
	component: AdminPolicyHistoryPage,
});

function AdminPolicyHistoryPage() {
	const { ruleSets } = Route.useLoaderData();

	return (
		<AdminShell currentPath="/admin-kppn/policy/history">
			<div className="space-y-6">
				<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
							Riwayat Versi Policy &amp; Regulasi
						</h1>
						<p className="text-xs text-muted-foreground sm:text-sm">
							Seluruh versi rule set yang tercatat, termasuk tanggal publikasi dan arsip
						</p>
					</div>
					<a
						href="/admin-kppn/policy/rule-sets"
						className="inline-flex items-center gap-1.5 self-start rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground shadow-xs transition hover:bg-surface-muted"
					>
						<Scale className="size-3.5 text-primary" />
						<span>Rule Set IKPA</span>
					</a>
				</div>

				<RuleSetVersions ruleSets={ruleSets} />

				<div className="flex items-start gap-2 rounded-lg bg-surface-muted/50 p-3 text-xs text-muted-foreground">
					<Info className="mt-0.5 size-4 shrink-0 text-primary" />
					<p>
						Prinsip immutability memastikan bahwa perubahan policy versi baru tidak akan
						mengubah atau menghitung ulang nilai snapshot historis yang telah terbit.
					</p>
				</div>
			</div>
		</AdminShell>
	);
}
