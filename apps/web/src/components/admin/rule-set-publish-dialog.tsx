import { AlertTriangle, Scale, X } from "lucide-react";

interface RuleSetPublishDialogProps {
	isOpen: boolean;
	onClose: () => void;
	onConfirmPublish: () => void;
	busy: boolean;
	version: string;
	effectiveFrom: string;
	activeVersion: string | null;
	changeCount: number;
}

/** Konfirmasi publish: menjelaskan apa yang langsung terjadi (keputusan pemilik 2026-12-08). */
export function RuleSetPublishDialog({
	isOpen,
	onClose,
	onConfirmPublish,
	busy,
	version,
	effectiveFrom,
	activeVersion,
	changeCount,
}: RuleSetPublishDialogProps) {
	if (!isOpen) return null;

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4 backdrop-blur-xs">
			<div
				role="dialog"
				aria-modal="true"
				aria-labelledby="publish-title"
				className="w-full max-w-lg space-y-4 rounded-xl border border-border bg-background p-6 shadow-2xl"
			>
				<div className="flex items-start justify-between">
					<div className="flex items-center gap-3">
						<div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
							<Scale className="size-5" />
						</div>
						<div>
							<h3 id="publish-title" className="text-base font-semibold text-foreground">
								Publikasikan Rule Set {version}?
							</h3>
							<p className="text-xs text-muted-foreground">Tanggal efektif surat: {effectiveFrom}</p>
						</div>
					</div>
					<button
						type="button"
						onClick={onClose}
						aria-label="Tutup"
						className="rounded-lg p-1 text-muted-foreground hover:bg-surface-muted"
					>
						<X className="size-4" />
					</button>
				</div>

				<ul className="list-disc space-y-1.5 rounded-lg border border-border/80 bg-surface p-4 pl-8 text-xs text-muted-foreground">
					<li>
						Berlaku <strong className="text-foreground">langsung</strong> untuk seluruh satker tahun
						anggaran ini; perhitungan ulang bulan mana pun memakai aturan baru.
					</li>
					{activeVersion && (
						<li>
							Versi <strong className="text-foreground">{activeVersion}</strong> diarsipkan (retired).
						</li>
					)}
					<li>Snapshot yang sudah tersimpan tetap memakai versi aturan asalnya.</li>
					<li>Reminder terjadwal dengan versi lama dilewati.</li>
					<li>
						{changeCount} nilai berubah dibanding {activeVersion ?? "versi sebelumnya"}.
					</li>
				</ul>

				<div className="flex items-start gap-2 rounded-lg bg-warning/10 p-3 text-xs text-warning">
					<AlertTriangle className="mt-0.5 size-4 shrink-0" />
					<p>Rule set yang sudah dipublish tidak dapat diubah atau dihapus; perubahan berikutnya dibuat sebagai versi baru.</p>
				</div>

				<div className="flex justify-end gap-2">
					<button
						type="button"
						onClick={onClose}
						disabled={busy}
						className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted"
					>
						Batal
					</button>
					<button
						type="button"
						onClick={onConfirmPublish}
						disabled={busy}
						className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
					>
						{busy ? "Memproses…" : "Publish sekarang"}
					</button>
				</div>
			</div>
		</div>
	);
}
