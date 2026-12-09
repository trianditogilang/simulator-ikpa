import { type DeadlineFormula, evaluateDeadline } from "@simulator-ikpa/policy-reminder";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { AlertTriangle, CalendarDays, Clock, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { AdminShell } from "@/components/layout/admin-shell";
import { formatDate } from "@/lib/format";
import { fetchAdminWorkdays, removeWorkday, saveWorkday } from "@/services/admin-policy-service";

const wibYear = () => new Date(Date.now() + 7 * 3_600_000).getUTCFullYear();

export const Route = createFileRoute("/admin-kppn/policy/workdays")({
	validateSearch: (search: Record<string, unknown>): { year?: number } => ({
		year: Number(search.year) || undefined,
	}),
	loaderDeps: ({ search }) => ({ year: search.year ?? wibYear() }),
	loader: ({ deps: { year } }) => fetchAdminWorkdays(year),
	component: AdminWorkdaysPage,
});

const MONTHS = [
	"Januari", "Februari", "Maret", "April", "Mei", "Juni",
	"Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const DAY_HEADERS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

const iso = (y: number, m: number, d: number) =>
	`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const isWeekend = (date: string) => weekday(date) === 0 || weekday(date) === 6;

type Entry = { date: string; isHoliday: boolean; description: string };

function AdminWorkdaysPage() {
	const { days, calendar, invoiceFormula, outputFormula } = Route.useLoaderData();
	const year = Route.useSearch().year ?? wibYear();
	const navigate = useNavigate({ from: Route.fullPath });
	const router = useRouter();

	const [month, setMonth] = useState(1);
	const [form, setForm] = useState<Entry>({ date: iso(year, 1, 1), isHoliday: true, description: "" });
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
	const [bastDate, setBastDate] = useState(iso(year, 12, 15));
	const [outputMonth, setOutputMonth] = useState(12);

	const byDate = new Map(days.map((d) => [d.date, d]));
	const holidays = days.filter((d) => d.isHoliday);
	const specialWorkdays = days.filter((d) => !d.isHoliday);
	const existing = byDate.get(form.date);

	let effectiveDays = 0;
	for (let m = 1; m <= 12; m++) {
		const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
		for (let d = 1; d <= last; d++) {
			const date = iso(year, m, d);
			const entry = byDate.get(date);
			if (entry ? !entry.isHoliday : !isWeekend(date)) effectiveDays++;
		}
	}

	const run = async (action: () => Promise<unknown>, ok: string) => {
		setBusy(true);
		setMessage(null);
		try {
			await action();
			setMessage({ ok: true, text: ok });
			await router.invalidate();
		} catch (error) {
			setMessage({ ok: false, text: error instanceof Error ? error.message : "Gagal menyimpan." });
		} finally {
			setBusy(false);
		}
	};

	const pick = (date: string) => {
		const entry = byDate.get(date);
		// Only the editable fields: the server schema rejects extra keys such as updatedAt.
		setForm(
			entry
				? { date: entry.date, isHoliday: entry.isHoliday, description: entry.description }
				: { date, isHoliday: !isWeekend(date), description: "" },
		);
		setMessage(null);
	};

	const deadline = (formula: unknown, ctx: { bastDate?: string; month?: number }) => {
		if (!formula) return "Policy tidak aktif";
		try {
			return formatDate(evaluateDeadline(formula as DeadlineFormula, { year, ...ctx }, calendar));
		} catch {
			return "—";
		}
	};

	const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
	const leadingBlanks = (weekday(iso(year, month, 1)) + 6) % 7;

	return (
		<AdminShell currentPath="/admin-kppn/policy/workdays">
			<div className="space-y-6">
				<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
							Kalender Hari Kerja
						</h1>
						<p className="text-xs text-muted-foreground sm:text-sm">
							Dipakai untuk tenggat H+17 Tagihan, laporan Capaian Output, skor, dan reminder seluruh satker
						</p>
					</div>
					<select
						aria-label="Pilih tahun kalender"
						value={year}
						onChange={(e) => navigate({ search: { year: Number(e.target.value) } })}
						className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
					>
						{[...new Set([wibYear(), wibYear() + 1, year])].sort().map((y) => (
							<option key={y} value={y}>
								{y}
							</option>
						))}
					</select>
				</div>

				{holidays.length === 0 && (
					<div role="alert" className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-4 text-xs text-warning">
						<AlertTriangle className="mt-0.5 size-4 shrink-0" />
						<p>
							Belum ada hari libur untuk {year}. Tenggat berbasis hari kerja hanya melewati Sabtu dan Minggu
							sampai libur nasional dan cuti bersama dimasukkan.
						</p>
					</div>
				)}

				<div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
					<SummaryCard label="Hari kerja efektif" value={`${effectiveDays} hari`} />
					<SummaryCard label="Libur nasional & cuti bersama" value={`${holidays.length} hari`} />
					<SummaryCard label="Hari kerja khusus (Sabtu/Minggu)" value={`${specialWorkdays.length} hari`} />
				</div>

				<div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
					<div className="space-y-4 rounded-xl border border-border/80 bg-surface p-5 shadow-xs lg:col-span-7">
						<div className="flex items-center justify-between">
							<div className="flex items-center gap-2">
								<CalendarDays className="size-4 text-primary" />
								<h3 className="text-sm font-semibold text-foreground">
									{MONTHS[month - 1]} {year}
								</h3>
							</div>
							<select
								aria-label="Pilih bulan"
								value={month}
								onChange={(e) => setMonth(Number(e.target.value))}
								className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground"
							>
								{MONTHS.map((name, i) => (
									<option key={name} value={i + 1}>
										{name}
									</option>
								))}
							</select>
						</div>
						<div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-muted-foreground">
							{DAY_HEADERS.map((d) => (
								<span key={d} className={d === "Sab" || d === "Min" ? "text-danger" : undefined}>
									{d}
								</span>
							))}
						</div>
						<div className="grid grid-cols-7 gap-1">
							{Array.from({ length: lastDay }, (_, i) => {
								const date = iso(year, month, i + 1);
								const entry = byDate.get(date);
								const off = entry ? entry.isHoliday : isWeekend(date);
								return (
									<button
										key={date}
										type="button"
										onClick={() => pick(date)}
										title={entry?.description}
										style={i === 0 ? { gridColumnStart: leadingBlanks + 1 } : undefined}
										className={`flex h-12 flex-col items-center justify-between rounded-lg border p-1 text-xs ${
											form.date === date
												? "border-primary bg-primary/10"
												: off
													? "border-danger/40 bg-danger/10 font-semibold text-danger"
													: "border-border/60 bg-background text-foreground hover:border-primary/40"
										}`}
									>
										<span>{i + 1}</span>
										{entry && (
											<span className={`rounded px-1 text-[9px] font-semibold ${entry.isHoliday ? "bg-danger/20 text-danger" : "bg-success/20 text-success"}`}>
												{entry.isHoliday ? "Libur" : "Kerja"}
											</span>
										)}
									</button>
								);
							})}
						</div>
						<p className="border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
							Merah: bukan hari kerja (akhir pekan atau libur). Klik tanggal untuk mengubahnya.
						</p>
					</div>

					<form
						className="space-y-3 rounded-xl border border-border/80 bg-surface p-5 text-xs shadow-xs lg:col-span-5"
						onSubmit={(e) => {
							e.preventDefault();
							run(() => saveWorkday(form), `Tanggal ${formatDate(form.date)} tersimpan.`);
						}}
					>
						<h3 className="text-sm font-semibold text-foreground">
							{existing ? "Ubah tanggal" : "Tambah tanggal"}
						</h3>
						<label className="block space-y-1">
							<span className="font-medium text-muted-foreground">Tanggal</span>
							<input
								type="date"
								required
								value={form.date}
								onChange={(e) => pick(e.target.value)}
								className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground"
							/>
						</label>
						<label className="block space-y-1">
							<span className="font-medium text-muted-foreground">Jenis</span>
							<select
								value={form.isHoliday ? "holiday" : "workday"}
								onChange={(e) => setForm({ ...form, isHoliday: e.target.value === "holiday" })}
								className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground"
							>
								<option value="holiday">Libur (libur nasional / cuti bersama)</option>
								<option value="workday">Hari kerja khusus (Sabtu/Minggu masuk kerja)</option>
							</select>
						</label>
						<label className="block space-y-1">
							<span className="font-medium text-muted-foreground">Keterangan</span>
							<input
								required
								maxLength={200}
								value={form.description}
								onChange={(e) => setForm({ ...form, description: e.target.value })}
								placeholder="Contoh: Cuti Bersama Idul Fitri 1448 H"
								className="h-9 w-full rounded-lg border border-border bg-background px-3 text-foreground"
							/>
						</label>
						{message && (
							<output className={`block ${message.ok ? "text-success" : "text-danger"}`}>
								{message.text}
							</output>
						)}
						<div className="flex gap-2">
							<button
								type="submit"
								disabled={busy}
								className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary py-2 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
							>
								<Save className="size-3.5" />
								Simpan
							</button>
							{existing && (
								<button
									type="button"
									disabled={busy}
									onClick={() =>
										run(() => removeWorkday(form.date), `Tanggal ${formatDate(form.date)} dihapus dari kalender.`)
									}
									className="inline-flex items-center gap-1.5 rounded-lg border border-danger/40 px-3 py-2 font-semibold text-danger hover:bg-danger/10 disabled:opacity-60"
								>
									<Trash2 className="size-3.5" />
									Hapus
								</button>
							)}
						</div>
						<p className="text-[11px] text-muted-foreground">
							Perubahan langsung berlaku untuk tenggat seluruh satker dan tercatat di audit.
						</p>
					</form>
				</div>

				<div className="space-y-4 rounded-xl border border-border/80 bg-surface p-5 shadow-xs">
					<div className="flex items-center gap-2">
						<Clock className="size-4 text-primary" />
						<h3 className="text-sm font-semibold text-foreground">Contoh dampak terhadap tenggat</h3>
					</div>
					<div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
						<label className="space-y-1 rounded-lg border border-border/60 bg-background p-4">
							<span className="block font-medium text-muted-foreground">Tanggal BAST/BAPP</span>
							<input
								type="date"
								value={bastDate}
								onChange={(e) => setBastDate(e.target.value)}
								className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-foreground"
							/>
							<span className="block pt-1 text-muted-foreground">Batas SPM-LS (H+17 hari kerja)</span>
							<span className="block text-base font-semibold text-foreground">
								{bastDate ? deadline(invoiceFormula, { bastDate }) : "—"}
							</span>
						</label>
						<label className="space-y-1 rounded-lg border border-border/60 bg-background p-4">
							<span className="block font-medium text-muted-foreground">Bulan laporan Capaian Output</span>
							<select
								value={outputMonth}
								onChange={(e) => setOutputMonth(Number(e.target.value))}
								className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-foreground"
							>
								{MONTHS.map((name, i) => (
									<option key={name} value={i + 1}>
										{name} {year}
									</option>
								))}
							</select>
							<span className="block pt-1 text-muted-foreground">Batas laporan (5 hari kerja setelah akhir bulan)</span>
							<span className="block text-base font-semibold text-foreground">
								{deadline(outputFormula, { month: outputMonth })}
							</span>
						</label>
					</div>
				</div>

				<div className="overflow-x-auto rounded-xl border border-border/80 bg-surface shadow-xs">
					<table className="w-full text-left text-xs">
						<thead className="border-b border-border/60 text-muted-foreground">
							<tr>
								<th className="px-4 py-2 font-semibold">Tanggal</th>
								<th className="px-4 py-2 font-semibold">Jenis</th>
								<th className="px-4 py-2 font-semibold">Keterangan</th>
								<th className="px-4 py-2" />
							</tr>
						</thead>
						<tbody>
							{days.length === 0 && (
								<tr>
									<td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
										Belum ada tanggal untuk {year}.
									</td>
								</tr>
							)}
							{days.map((d) => (
								<tr key={d.date} className="border-b border-border/40 last:border-0">
									<td className="whitespace-nowrap px-4 py-2 font-medium text-foreground">{formatDate(d.date)}</td>
									<td className="px-4 py-2">{d.isHoliday ? "Libur" : "Hari kerja khusus"}</td>
									<td className="px-4 py-2 text-muted-foreground">{d.description}</td>
									<td className="px-4 py-2 text-right">
										<button
											type="button"
											onClick={() => {
												pick(d.date);
												setMonth(Number(d.date.slice(5, 7)));
											}}
											className="font-semibold text-primary hover:underline"
										>
											Ubah
										</button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</div>
		</AdminShell>
	);
}

function SummaryCard({ label, value }: { label: string; value: string }) {
	return (
		<div className="rounded-xl border border-border/80 bg-surface p-4 shadow-xs">
			<span className="text-xs font-semibold text-muted-foreground">{label}</span>
			<div className="mt-2 text-2xl font-semibold tracking-tight text-foreground">{value}</div>
		</div>
	);
}
