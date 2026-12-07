import { useState } from "react";

/**
 * DEMO-01 "Coba Demo": creates a sandbox satker with sample data and signs
 * the visitor in as its Operator, without email or password.
 */
export function TryDemoButton() {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function start() {
		setBusy(true);
		setError(null);
		try {
			const response = await fetch("/api/auth/demo/start", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: "{}",
			});
			if (response.ok) {
				window.location.assign("/operator/dashboard");
				return;
			}
			setError(
				response.status === 429
					? "Batas demo dari jaringan Anda tercapai (3 per 24 jam). Coba lagi besok."
					: response.status === 503
						? "Demo sedang penuh, coba lagi nanti."
						: "Demo gagal dibuat. Coba lagi.",
			);
		} catch {
			setError("Tidak dapat menghubungi server. Coba lagi.");
		}
		setBusy(false);
	}

	return (
		<div className="space-y-2">
			<button
				className="inline-flex min-h-10 items-center justify-center rounded-lg border border-primary/40 bg-surface px-4 py-2 text-xs font-semibold text-primary shadow-xs transition hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
				disabled={busy}
				onClick={start}
				type="button"
			>
				{busy ? "Menyiapkan data contoh…" : "Coba Demo"}
			</button>
			<p className="text-xs text-muted-foreground">
				Tanpa daftar. Satker contoh milik Anda sendiri, dihapus otomatis setelah 24 jam.
			</p>
			{error ? (
				<p
					role="alert"
					className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-danger"
				>
					{error}
				</p>
			) : null}
		</div>
	);
}
