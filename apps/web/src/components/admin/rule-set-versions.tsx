import { Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import type { AdminRuleSetRecord } from "@/services/admin-policy-service";
import { formatDate } from "@/lib/format";

const STATUS_LABEL: Record<string, string> = {
	published: "Published ✓",
	draft: "Draft",
	retired: "Retired",
};

const STATUS_CLASS: Record<string, string> = {
	published: "bg-success/10 text-success",
	draft: "bg-warning/10 text-warning",
	retired: "bg-surface-muted text-muted-foreground",
};

/** Rule set versions straight from the database (UAT-07: no mock data in production). */
export function RuleSetVersions({ ruleSets }: { ruleSets: AdminRuleSetRecord[] }) {
	if (ruleSets.length === 0) {
		return (
			<div className="rounded-xl border border-dashed border-border/80 bg-surface p-8 text-center text-xs text-muted-foreground">
				Belum ada rule set tercatat di database.
			</div>
		);
	}

	return (
		<div className="rounded-xl border border-border/80 bg-surface shadow-xs">
			<div className="overflow-x-auto">
				<table className="w-full text-left text-xs">
					<thead>
						<tr className="border-b border-border/80 bg-surface-muted/50 font-semibold text-muted-foreground">
							<th className="py-3 pl-4 pr-2">Versi</th>
							<th className="px-3 py-3">Status</th>
							<th className="px-3 py-3">Berlaku Sejak</th>
							<th className="px-3 py-3">Sumber Regulasi</th>
							<th className="px-3 py-3">Catatan Perubahan</th>
							<th className="px-3 py-3">Dipublikasikan / Diarsipkan</th>
							<th className="py-3 pl-2 pr-4" />
						</tr>
					</thead>
					<tbody className="divide-y divide-border/60">
						{ruleSets.map((rs) => (
							<tr key={rs.id}>
								<td className="py-3 pl-4 pr-2 font-semibold text-foreground">
									<span className="inline-flex items-center gap-1.5">
										{rs.version}
										{rs.status !== "draft" && (
											<Lock aria-label="Terkunci" className="size-3 text-muted-foreground" />
										)}
									</span>
								</td>
								<td className="px-3 py-3">
									<span
										className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
											STATUS_CLASS[rs.status] ?? STATUS_CLASS.retired
										}`}
									>
										{STATUS_LABEL[rs.status] ?? rs.status}
									</span>
								</td>
								<td className="px-3 py-3 font-medium text-foreground">
									{formatDate(rs.effectiveFrom)}
								</td>
								<td className="px-3 py-3 text-muted-foreground">{rs.sourceRegulation}</td>
								<td className="px-3 py-3 text-muted-foreground">{rs.changeNotes || "—"}</td>
								<td className="px-3 py-3 text-muted-foreground">
									{rs.retiredAt
										? `Diarsipkan ${formatDate(rs.retiredAt)}`
										: rs.publishedAt
											? formatDate(rs.publishedAt)
											: "Belum dipublikasikan"}
								</td>
								<td className="py-3 pl-2 pr-4">
									<Link
										to="/admin-kppn/policy/rule-sets/$ruleSetId"
										params={{ ruleSetId: rs.id }}
										className="font-semibold text-primary hover:underline"
									>
										{rs.status === "draft" ? "Edit" : "Lihat"}
									</Link>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	);
}
