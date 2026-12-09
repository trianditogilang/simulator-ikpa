# TASK LIST Simulator Penilaian IKPA

**Basis:** PRD v1.3, FSD v1.0, TSD v1.0, ERD v1.0, UI/UX Design System v1.0, dan UI/UX Wireframes v1.0  
**Strategi delivery:** UI-first dengan dummy data yang contract-driven, dilanjutkan backend, kemudian integrasi bertahap per domain   
**Status:** Siap dijadikan backlog implementasi setelah decision gate Fase 0 diselesaikan

> Simulator adalah alat bantu internal, bukan sumber nilai IKPA resmi. Parameter 2026 yang belum diverifikasi tidak boleh dianggap final atau mandatory.

> **Catatan sinkronisasi (2026-11-18):** basis v1 di atas adalah histori. Kontrak aktif adalah `docs/revisi-v2/` beserta addendum-nya, dan stack mengikuti [ADR-008](adr/ADR-008-data-residency-self-hosted-stack.md): PostgreSQL + `pg`, Nitro `node-server` dalam container, Better Auth, SMTP, cron VPS, dan storage lokal. Rujukan Clerk, Neon, QStash, Resend, Vercel, Cloudflare, atau R2 pada task yang sudah selesai adalah bukti stack lama.

## 1. Cara Menggunakan Task List

- Kerjakan task sesuai dependensi, bukan hanya urutan nomor.
- Task kecil dibatasi maksimal **1-2 file**. File hasil generate, lockfile, dan migration SQL tetap dihitung sebagai file yang disentuh.
- Jika saat eksekusi task kecil ternyata membutuhkan file ketiga, pecah menjadi task baru. Jangan memperluas scope diam-diam.
- Task besar dipakai untuk migrasi struktur, perubahan lintas-modul, investigasi regulasi, integrasi kompleks, security review, E2E, atau pekerjaan long-running.
- Pada Fase UI, komponen hanya membaca kontrak dan mock service. Komponen dilarang mengimpor fixture mentah secara langsung agar penggantian ke backend tidak memerlukan rewrite UI.
- Setiap task harus lulus Definition of Done-nya sebelum task dependen dimulai.
- Setiap agent yang menyelesaikan task **wajib** memperbarui `docs/BACKLOG.md` dan menambahkan catatan append-only ke `docs/DEVLOG.md` sebelum menyerahkan hasil.
- Agent juga menandai checkbox task pada file ini setelah seluruh DoD dan verifikasi lulus. Task yang masih gagal verifikasi tidak boleh ditandai selesai.
- `TASK-LIST-Simulator-IKPA.md`, `BACKLOG.md`, dan `DEVLOG.md` adalah **file metadata operasional**. Ketiganya wajib diperbarui tetapi tidak dihitung dalam batas 1–2 file implementasi untuk task kecil.
- `src/routeTree.gen.ts`, migration, snapshot, dan file generator lain tidak diedit manual.

### Protokol Penyelesaian Task untuk Semua Agent

Sebelum menyatakan task selesai, agent harus menjalankan urutan berikut:

1. Pastikan scope file, acceptance criteria, dan Definition of Done task terpenuhi.
2. Jalankan verifikasi yang relevan dan catat command serta hasil ringkasnya.
3. Perbarui baris task di `docs/BACKLOG.md` menjadi `Completed`, termasuk tanggal, agent/role, file implementasi, dan bukti verifikasi.
4. Tambahkan entri baru di bagian paling atas log `docs/DEVLOG.md`; entri lama tidak boleh ditimpa atau dihapus.
5. Tandai checkbox task pada file ini dari `[ ]` menjadi `[x]`.
6. Bila task diblokir atau gagal verifikasi, gunakan status `Blocked`/`Needs Fix` di backlog dan tulis penyebab serta next action di devlog; checkbox tetap `[ ]`.

Minimum isi entri DEVLOG: task ID, ringkasan hasil, role/agent, file yang berubah, keputusan penting, verifikasi, risiko/known issue, dan task berikutnya yang terbuka.

## 2. Role Agent

| Role agent | Tanggung jawab utama |
|---|---|
| Product & IKPA Analyst | Traceability requirement, keputusan scope, asumsi dan verifikasi regulasi |
| Solution Architect | Boundary modul, ADR, kontrak lintas-layer, dependency sequencing |
| UI/UX Designer | Token, pola interaksi, responsive states, prototype acceptance |
| Frontend Foundation Agent | Workspace web, design system, layout, shared components |
| Frontend Operator Agent | Seluruh area Operator Satker |
| Frontend Admin Agent | Seluruh area Admin KPPN |
| Domain Engine Agent | Engine IKPA deterministik dan golden tests |
| Database Agent | Drizzle schema, migration, seed, constraint, scoped query |
| Auth & Access Agent | Clerk, access resolver, route guard, tenant isolation |
| Backend Domain Agent | Server functions/query/mutation domain operasional |
| Policy & Reminder Agent | Rule set, compliance guard, deadline, scheduler, delivery |
| Import & Export Agent | CSV/XLSX, job import, PDF/XLSX export |
| QA Agent | Unit, integration, component, E2E, regression |
| Security Agent | Threat model, webhook signature, isolation, upload/export security |
| DevOps Agent | Environment, CI/CD, Vercel, Cloudflare, observability |
| Technical Writer | Panduan pengguna, runbook, dokumentasi keputusan dan handoff |

## 3. Hasil Review dan Decision Gate

Temuan berikut harus diakomodasi sebelum implementasi terkait dianggap final:

1. Repo saat ini masih satu aplikasi TanStack Start minimal, sedangkan TSD mengusulkan monorepo. Task list memilih migrasi terkontrol ke struktur TSD sebelum halaman UI bertambah banyak.
2. Daftar kode revisi, kurva deviasi, bucket kontrak, aturan BLU, KKP/UP-TUP, dan event mandatory 2026 belum tervalidasi formal.
3. Interpretasi BAST/BAPP sebagai hari ke-0 atau hari ke-1 serta makna H-0 belum dikunci.
4. `minLeadDays >= 1` bertentangan dengan contoh delivery H-0. Kontrak policy perlu memakai `allowedLeadDays` atau aturan override yang eksplisit.
5. Kalender kerja pada ERD hanya diikat ke tahun, sementara dokumen menghendaki histori/versioning. Desain final harus mencegah perubahan kalender mengubah interpretasi histori.
6. Strategi memilih rule set pada rentang tanggal efektif dan aturan hanya satu versi aktif perlu constraint/resolver yang eksplisit.
7. Storage file import belum final: R2 bersifat opsional, sedangkan runtime Vercel tidak cocok untuk penyimpanan file permanen.
8. Library decimal, parser XLSX, dan generator PDF belum dipilih.
9. Retensi audit, snapshot, import file, dan notification delivery harus diputuskan sebelum produksi.
10. Pengguna yang memiliki mapping Admin dan Operator diarahkan ke Admin berdasarkan TSD; kebutuhan switch context harus diputuskan secara eksplisit.

## 4. Fase 0 â€” Governance, Kontrak, dan Keputusan Arsitektur

- [x] **F0-01 â€” Buat matriks traceability requirement-ke-fitur.** [Role: Product & IKPA Analyst]
  **File:** `docs/traceability-matrix.md`  
  **DoD:** Seluruh PUB/OPS/ADM, acceptance criteria PRD/FSD, tabel ERD, state wireframe, dan test TSD memiliki ID implementasi serta status MVP.

- [x] **F0-02 â€” Dokumentasikan status verifikasi parameter IKPA 2026.** [Role: Product & IKPA Analyst]
  **File:** `docs/regulatory-verification-2026.md`  
  **DoD:** Setiap parameter memiliki nilai sementara, sumber, pemilik verifikasi, status `verified/needs_verification`, dan larangan go-live bila belum valid.

- [x] **F0-03 â€” Putuskan interpretasi kalender kerja dan H+17/H-0.** [Role: Product & IKPA Analyst]
  **File:** `docs/adr/ADR-001-workday-boundaries.md`  
  **Depends:** F0-02  
  **DoD:** Inklusivitas tanggal awal/akhir, weekend, override hari kerja, timezone, dan contoh lintas bulan terdokumentasi tanpa ambiguitas.

- [x] **F0-04 â€” Putuskan versioning kalender kerja.** [Role: Solution Architect]
  **File:** `docs/adr/ADR-002-workday-versioning.md`  
  **Depends:** F0-03  
  **DoD:** Memilih kalender immutable per rule set atau calendar version terpisah, termasuk dampak ERD dan snapshot.

- [x] **F0-05 â€” Putuskan semantik lead time termasuk H-0.** [Role: Solution Architect]
  **File:** `docs/adr/ADR-003-reminder-lead-days.md`  
  **DoD:** Konflik `minLeadDays >= 1` versus H-0 diselesaikan dan schema final dijelaskan.

- [x] **F0-06 â€” Putuskan resolver versi rule set.** [Role: Solution Architect]
  **File:** `docs/adr/ADR-004-rule-set-resolution.md`  
  **DoD:** Aturan effective range, publish, retire, overlap, rollback, dan histori snapshot eksplisit.

- [x] **F0-07 â€” Tetapkan struktur monorepo dan package manager.** [Role: Solution Architect]
  **File:** `docs/adr/ADR-005-repository-structure.md`  
  **DoD:** Memilih npm workspaces atau alternatif, mapping starter saat ini ke `apps/web`, serta boundary `db`, `ikpa-engine`, `policy-reminder`, `access-control`, dan `ui`.

- [x] **F0-08 â€” Pilih dependency decimal, XLSX, PDF, dan storage import.** [Role: Solution Architect]
  **File:** `docs/adr/ADR-006-runtime-dependencies.md`  
  **DoD:** Pilihan dibandingkan dari presisi, keamanan, serverless compatibility, ukuran bundle, lisensi, dan maintenance.

- [x] **F0-09 â€” Putuskan akses ganda Admin/Operator.** [Role: Product & IKPA Analyst]
  **File:** `docs/adr/ADR-007-access-precedence.md`  
  **DoD:** Redirect default, pilihan satker, pergantian konteks, dan session behavior ditetapkan.

- [x] **F0-10 â€” Tetapkan kebijakan retensi dan klasifikasi data.** [Role: Security Agent]
  **File:** `docs/data-retention-and-classification.md`  
  **DoD:** Retensi audit/snapshot/import/delivery, data personal, redaction log, dan prosedur penghapusan disetujui.

- [x] **F0-11 â€” Definisikan kontrak frontend bersama.** [Role: Solution Architect]
  **Files:** `packages/contracts/src/index.ts`, `packages/contracts/src/schemas.ts`  
  **Depends:** F0-03â€“F0-09  
  **DoD:** DTO akses, konteks global, indikator, snapshot, policy, delivery, pagination, filter, dan structured error tersedia tanpa dependensi UI/database.

- [x] **F0-12 â€” Buat katalog mock scenario.** [Role: UI/UX Designer]
  **File:** `docs/mock-scenarios.md`  
  **Depends:** F0-11  
  **DoD:** Scenario normal, empty, incomplete, risky, stale rule set, policy locked, delivery failed, unauthorized, dan server error memiliki expected UI.

## 5. Fase 1 â€” Workspace dan UI Foundation

- [x] **F1-01 â€” Migrasikan starter ke workspace target.** [Role: Solution Architect]
  **Scope:** Struktur root, `apps/web`, dan `packages/*` sesuai ADR-005  
  **Depends:** F0-07  
  **DoD:** `npm install`, dev server, route generation, typecheck, lint, dan build starter lulus tanpa kehilangan riwayat source.

- [x] **F1-02 â€” Pasang dependency UI yang sudah disetujui.** [Role: Frontend Foundation Agent]
  **Files:** `package.json`, `package-lock.json`  
  **Depends:** F1-01  
  **DoD:** shadcn/Radix, lucide-react, Recharts, form/validation, dan test UI tersedia dengan versi terkunci.

- [x] **F1-03 â€” Konfigurasi token warna dan typography.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/styles.css`, `apps/web/src/lib/design-tokens.ts`  
  **DoD:** Token sesuai design system, Inter, tabular numbers, focus ring, semantic statuses, dan reduced motion tersedia.

- [x] **F1-04 â€” Buat primitive status dan badge.** [Role: Frontend Foundation Agent]
  **Files:** `packages/ui/src/components/status-badge.tsx`, `packages/ui/src/components/rule-set-badge.tsx`  
  **Depends:** F1-03  
  **DoD:** Status tidak bergantung warna saja dan memiliki label serta accessible name.

- [x] **F1-05 â€” Buat komponen context header.** [Role: Frontend Foundation Agent]
  **Files:** `packages/ui/src/components/context-header.tsx`, `packages/ui/src/components/context-selector.tsx`  
  **Depends:** F0-11, F1-03  
  **DoD:** Satker/KPPN, tahun, periode, mode akses, dan rule set tampil responsif.

- [x] **F1-06 â€” Buat state loading dan error.** [Role: Frontend Foundation Agent]
  **Files:** `packages/ui/src/components/loading-state.tsx`, `packages/ui/src/components/error-state.tsx`  
  **DoD:** Skeleton mempertahankan layout; error menampilkan retry dan request ID aman.

- [x] **F1-07 â€” Buat state empty dan incomplete.** [Role: Frontend Foundation Agent]
  **Files:** `packages/ui/src/components/empty-state.tsx`, `packages/ui/src/components/incomplete-state.tsx`  
  **DoD:** Kedua state memiliki penjelasan, domain terdampak, dan CTA kontekstual.

- [x] **F1-08 â€” Buat komponen disclaimer dan policy lock.** [Role: Frontend Foundation Agent]
  **Files:** `packages/ui/src/components/simulation-disclaimer.tsx`, `packages/ui/src/components/policy-lock-alert.tsx`  
  **DoD:** Disclaimer nilai tidak resmi dan alasan field terkunci dapat dipakai lintas halaman.

- [x] **F1-09 â€” Buat shell publik.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/components/layout/public-shell.tsx`, `apps/web/src/components/layout/public-header.tsx`  
  **DoD:** Header, content width, mobile layout, dan CTA login sesuai wireframe.

- [x] **F1-10 â€” Buat shell Operator.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/components/layout/operator-shell.tsx`, `apps/web/src/components/layout/operator-navigation.tsx`  
  **Depends:** F1-05  
  **DoD:** Sidebar desktop, sheet/bottom navigation mobile, dan active route lengkap.

- [x] **F1-11 â€” Buat shell Admin KPPN.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/components/layout/admin-shell.tsx`, `apps/web/src/components/layout/admin-navigation.tsx`  
  **Depends:** F1-05  
  **DoD:** Mode Admin terlihat jelas dan shortcut policy tersedia pada mobile.

- [x] **F1-12 â€” Buat format lokal Indonesia.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/lib/format.ts`, `apps/web/src/lib/format.test.ts`  
  **DoD:** Rupiah, persen, permil, nilai, tanggal, waktu WIB, dan selisih poin teruji.

- [x] **F1-13 â€” Buat antarmuka mock service.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/mocks/service.ts`, `apps/web/src/mocks/scenario.ts`  
  **Depends:** F0-11, F0-12  
  **DoD:** UI dapat memilih scenario dan menerima Promise/structured error seperti backend.

## 6. Fase 2 â€” UI Publik dan Akses dengan Dummy Data

- [x] **F2-01 â€” Buat landing page content component.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/components/public/landing-content.tsx`, `apps/web/src/components/public/indicator-summary.tsx`  
  **Depends:** F1-09  
  **DoD:** Hero, manfaat, indikator, disclaimer, dan CTA sesuai WF-01.

- [x] **F2-02 â€” Hubungkan route landing page.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/routes/index.tsx`, `apps/web/src/routeTree.gen.ts`  
  **Depends:** F2-01  
  **DoD:** Route publik responsif dan metadata dasar benar.

- [x] **F2-03 â€” Buat UI sign-in dummy.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/components/public/sign-in-panel.tsx`, `apps/web/src/routes/sign-in.tsx`  
  **DoD:** Loading, error, reset/MFA placeholder, dan redirect intent divisualisasikan tanpa auth nyata.

- [x] **F2-04 â€” Buat halaman akses belum diberikan.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/components/access/access-pending.tsx`, `apps/web/src/routes/access-pending.tsx`  
  **DoD:** Email tersamarkan, instruksi Admin KPPN, logout dummy, dan state mobile tersedia.

- [x] **F2-05 â€” Buat halaman pilih satker.** [Role: Frontend Foundation Agent]
  **Files:** `apps/web/src/components/access/org-picker.tsx`, `apps/web/src/routes/select-organization.tsx`  
  **Depends:** F0-09  
  **DoD:** Search, daftar satker, empty state, dan active selection sesuai WF-04.

## 7. Fase 3 â€” UI Operator dengan Dummy Data

- [x] **F3-01 â€” Buat fixture konteks dan dashboard Operator.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/mocks/operator-context.ts`, `apps/web/src/mocks/operator-dashboard.ts`  
  **Depends:** F1-13  
  **DoD:** Scenario lengkap, incomplete, risky, dan no-deadline memenuhi kontrak bersama.

- [x] **F3-02 â€” Buat kartu skor utama dan indikator.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/components/operator/score-card.tsx`, `apps/web/src/components/operator/indicator-card.tsx`  
  **DoD:** Target, gap, kontribusi, tren, kelengkapan, rule set, dan disclaimer tampil.

- [x] **F3-03 â€” Buat panel deadline dan rekomendasi.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/components/operator/deadline-panel.tsx`, `apps/web/src/components/operator/recommendation-list.tsx`  
  **DoD:** Urgensi, indikator, deadline absolut/relatif, serta CTA input tersedia.

- [x] **F3-04 â€” Buat halaman Dashboard Operator.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/dashboard.tsx`, `apps/web/src/routeTree.gen.ts`  
  **Depends:** F3-01â€“F3-03  
  **DoD:** Semua state WF-OPS-01 dapat dipilih melalui mock scenario.

- [x] **F3-05 â€” Buat form konteks simulasi.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/components/operator/simulation-context-form.tsx`, `apps/web/src/components/operator/simulation-mode-tabs.tsx`  
  **DoD:** Actual/forecast/scenario, target, periode, BLU, dan unsaved state tampil jelas.

- [x] **F3-06 â€” Buat panel hasil simulasi dummy.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/components/operator/simulation-result.tsx`, `apps/web/src/components/operator/formula-trace.tsx`  
  **DoD:** Breakdown, override highlight, delta poin, warning, missing data, dan trace formula tersedia.

- [x] **F3-07 â€” Buat route Simulasi IKPA.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/simulation.tsx`, `apps/web/src/routeTree.gen.ts`  
  **Depends:** F3-05, F3-06  
  **DoD:** Panel hasil sticky desktop dan summary expandable mobile sesuai WF-OPS-02.

- [x] **F3-08 â€” Buat pola tabel/form input reusable.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/components/data/domain-data-table.tsx`, `apps/web/src/components/data/domain-form-drawer.tsx`  
  **DoD:** Loading, empty, error, pagination, filter, CRUD dummy, dirty state, dan confirmation tersedia.

- [x] **F3-09 â€” Buat UI Pagu & Revisi DIPA.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/budget-revisions.tsx`, `apps/web/src/mocks/budget-revisions.ts`  
  **Depends:** F3-08  
  **DoD:** Pagu 51/52/53/57, histori revisi, eligibility, semester, dan NKRA dummy tampil.

- [x] **F3-10 â€” Buat UI RPD & Realisasi.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/rpd-realization.tsx`, `apps/web/src/mocks/rpd-realization.ts`  
  **Depends:** F3-08  
  **DoD:** Grid bulanan, edit massal dummy, deviasi, penyerapan, dan chart placeholder responsif.

- [x] **F3-11 â€” Buat UI Kontrak & Tagihan.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/contracts-invoices.tsx`, `apps/web/src/mocks/contracts-invoices.ts`  
  **Depends:** F3-08  
  **DoD:** Tabs kontrak/tagihan/risiko, detail drawer, H+17, eligibility, dan status deadline tampil.

- [x] **F3-12 â€” Buat UI UP/TUP & KKP.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/up-tup-kkp.tsx`, `apps/web/src/mocks/up-tup-kkp.ts`  
  **Depends:** F3-08  
  **DoD:** Transaksi, interval, ringkasan tunai, target KKP, dan deadline dummy tampil.

- [x] **F3-13 â€” Buat UI Capaian Output.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/output-achievement.tsx`, `apps/web/src/mocks/output-achievement.ts`  
  **Depends:** F3-08  
  **DoD:** RO bulanan, konfirmasi, deadline, nilai eligibility, dan warning tampil.

- [x] **F3-14 â€” Buat UI SPM Dispensasi.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/spm-dispensation.tsx`, `apps/web/src/mocks/spm-dispensation.ts`  
  **Depends:** F3-08  
  **DoD:** Total Q4, dispensasi, rasio permil, pengurang, dan proyeksi risiko tampil.

- [x] **F3-15 â€” Buat wizard Import Data dummy.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/import.tsx`, `apps/web/src/mocks/import-job.ts`  
  **DoD:** Pilih file, validasi, preview, error row, confirm commit, progress async, dan result state tersedia.

- [x] **F3-16 â€” Buat UI Skenario & Riwayat.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/history.tsx`, `apps/web/src/mocks/simulations.ts`  
  **DoD:** List, filter, soft-delete dialog, duplicate, compare dua skenario, dan stale rule set banner tersedia.

- [x] **F3-17 â€” Buat UI Analisis & Rekomendasi.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/analysis.tsx`, `apps/web/src/mocks/analysis.ts`  
  **DoD:** Filter, prioritas, dampak, urgensi, deadline, dan deep-link ke input tampil.

- [x] **F3-18 â€” Buat UI Reminder Center.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/reminders.tsx`, `apps/web/src/mocks/reminders.ts`  
  **DoD:** Mandatory lock, preview jadwal, recipient, lead time, escalation, digest, reset default, dan invalid policy state tersedia.

- [x] **F3-19 â€” Buat UI Laporan & Ekspor.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/reports.tsx`, `apps/web/src/mocks/reports.ts`  
  **DoD:** Filter, preview isi laporan, pilihan XLSX/PDF, disclaimer, dan status generate dummy tersedia.

- [x] **F3-20 â€” Buat UI Panduan IKPA.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/guides.tsx`, `apps/web/src/mocks/guides.ts`  
  **DoD:** Delapan topik, formula, contoh, istilah, tips, source, dan verification badge tersedia.

- [x] **F3-21 â€” Buat UI Pengaturan Satker.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/settings.tsx`, `apps/web/src/mocks/settings.ts`  
  **DoD:** Profil, BLU, timezone, target, rule set, source regulation, dan daftar operator read-only tersedia.

## 8. Fase 4 — UI Admin KPPN dengan Dummy Data

- [x] **F4-01 — Buat fixture dashboard dan scope Admin.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/mocks/admin-context.ts`, `apps/web/src/mocks/admin-dashboard.ts`  
  **DoD:** Normal, no-data, risky, delivery-failed, dan policy-changed tersedia.

- [x] **F4-02 — Buat UI Dashboard Monitoring Admin.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/dashboard.tsx`, `apps/web/src/components/admin/risk-overview.tsx`  
  **Depends:** F4-01  
  **DoD:** Agregat, distribusi status, tren, satker prioritas, deadline, delivery, dan rule set tampil.

- [x] **F4-03 — Buat UI Daftar Satker.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/organizations/index.tsx`, `apps/web/src/mocks/admin-organizations.ts`  
  **DoD:** Search/filter/pagination, card mobile, skor, gap, risiko, deadline, dan update time tersedia.

- [x] **F4-04 — Buat UI Detail Satker read-only.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/organizations/$orgId.tsx`, `apps/web/src/mocks/admin-organization-detail.ts`  
  **DoD:** Dashboard, indikator, snapshot, reminder, audit relevan, export, dan tanpa aksi edit operasional.

- [x] **F4-05 — Buat UI Monitoring Risiko & Reminder.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/monitoring/reminders.tsx`, `apps/web/src/mocks/admin-reminders.ts`  
  **DoD:** Filter lintas satker, detail delivery drawer, error aman, dan retry confirmation dummy tersedia.

- [x] **F4-06 — Buat UI Laporan Agregat.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/reports.tsx`, `apps/web/src/mocks/admin-reports.ts`  
  **DoD:** Rekap nilai, indikator, risiko, kelengkapan, delivery, filter scope, dan preview export tersedia.

- [x] **F4-07 — Buat UI daftar Rule Set.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/policy/rule-sets/index.tsx`, `apps/web/src/mocks/rule-sets.ts`  
  **DoD:** Draft/published/retired, version, effective date, source, compare, clone, dan action availability tampil.

- [x] **F4-08 — Buat UI editor dan publish Rule Set.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/policy/rule-sets/$ruleSetId.tsx`, `apps/web/src/components/admin/rule-set-publish-dialog.tsx`  
  **DoD:** Sectioned editor, validation summary, assumptions, diff, impact reminder, dan explicit confirmation tersedia.

- [x] **F4-09 — Buat UI Reminder Policy.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/policy/reminders.tsx`, `apps/web/src/mocks/reminder-policies.ts`  
  **DoD:** Event, category, deadline DSL summary, allowed lead days, recipient, active state, dan validation preview tersedia.

- [x] **F4-10 — Buat UI Kalender Hari Kerja.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/policy/workdays.tsx`, `apps/web/src/mocks/workdays.ts`  
  **Depends:** F0-04  
  **DoD:** Kalender desktop/mobile, import preview, holiday/workday override, version, dan deadline impact tersedia.

- [x] **F4-11 — Buat UI Riwayat Versi Policy.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/policy/history.tsx`, `apps/web/src/mocks/policy-history.ts`  
  **DoD:** Diff versi, snapshot/delivery usage, publish actor, dan upcoming schedule impact tampil.

- [x] **F4-12 — Buat UI Audit Log.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/audit-logs.tsx`, `apps/web/src/mocks/audit-logs.ts`  
  **DoD:** Filter, actor/action/entity/time, before-after drawer, rule set, policy, dan request ID tersedia tanpa JSON mentah default.

- [x] **F4-13 — Buat UI Manajemen Akses.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/access.tsx`, `apps/web/src/mocks/access-management.ts`  
  **DoD:** Add/edit/disable/delete dummy, dynamic scope field, verified identity state, dan proteksi admin terakhir divisualisasikan.

## 9. Fase 5 â€” UI Review dan Prototype Acceptance

- [x] **F5-01 â€” Audit konsistensi desktop/tablet/mobile seluruh P0.** [Role: UI/UX Designer]
  **Scope:** Seluruh route UI Fase 2â€“4  
  **DoD:** Temuan dikelompokkan blocker/major/minor dan setiap perbaikan dibuat sebagai task kecil 1–2 file.

- [x] **F5-02 â€” Audit aksesibilitas UI.** [Role: QA Agent]
  **Scope:** Keyboard, focus, semantics, contrast, label, dialog, table/card mobile, reduced motion  
  **DoD:** Alur P0 dapat digunakan keyboard dan tidak menggunakan warna sebagai satu-satunya penanda.

- [x] **F5-03 — Buat component test untuk system states.** [Role: QA Agent]
  **Files:** `packages/ui/src/components/system-states.test.tsx`, `packages/ui/src/components/system-states.stories.tsx`  
  **DoD:** Loading, empty, incomplete, error, policy lock, dan stale rule set tervalidasi visual/fungsional.

- [x] **F5-04 — Buat smoke test navigasi mock.** [Role: QA Agent]
  **Scope:** Login dummy → Operator/Admin → seluruh route P0  
  **DoD:** Tidak ada route putus, console error, overflow kritis, atau state tanpa CTA.

- [x] **F5-05 â€” Laksanakan acceptance UI bersama stakeholder.** [Role: Product & IKPA Analyst]
  **File:** `docs/ui-acceptance-report.md`  
  **Depends:** F5-01â€“F5-04  
  **DoD:** Setiap wireframe P0 diterima atau memiliki change request bernomor sebelum backend dimulai.

### Task Perbaikan Hasil Audit F5-01

- [x] **F5-FIX-01 â€” Perbaiki responsivitas dan heading Dashboard Operator.** [Role: Frontend Operator Agent]
  **File:** `apps/web/src/routes/operator/dashboard.tsx`  
  **DoD:** Pemilih skenario membungkus pada mobile dan halaman memiliki satu `h1`.

- [x] **F5-FIX-02 â€” Tambahkan accessible name search reusable.** [Role: Frontend Foundation Agent]
  **File:** `apps/web/src/components/data/domain-data-table.tsx`  
  **DoD:** Search memiliki accessible name kontekstual pada seluruh tabel domain.

- [x] **F5-FIX-04 â€” Tambahkan label filter daftar Admin.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/organizations/index.tsx`, `apps/web/src/routes/admin-kppn/policy/rule-sets/index.tsx`  
  **DoD:** Search dan seluruh select filter memiliki accessible name eksplisit.

- [x] **F5-FIX-05 â€” Tambahkan label editor policy dan kalender.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/policy/rule-sets/$ruleSetId.tsx`, `apps/web/src/routes/admin-kppn/policy/workdays.tsx`  
  **DoD:** Seluruh input/select/textarea P0 memiliki label programatis.

- [x] **F5-FIX-06 â€” Tambahkan label kontrol Dashboard Admin dan Manajemen Akses.** [Role: Frontend Admin Agent]
  **Files:** `apps/web/src/routes/admin-kppn/dashboard.tsx`, `apps/web/src/routes/admin-kppn/access.tsx`  
  **DoD:** Search/filter form memiliki accessible name dan pilihan skenario menyampaikan state terpilih.

## 10. Fase 6 â€” Domain Engine IKPA

- [x] **F6-01 â€” Buat schema input/output engine.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/schemas.ts`, `packages/ikpa-engine/src/types.ts`  
  **Depends:** F0-02, F0-11  
  **DoD:** Decimal-safe, incomplete state, formula trace, warning, recommendation, rule set ID/version tervalidasi.

- [x] **F6-02 â€” Buat rule set parser dan invariant.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/rule-set.ts`, `packages/ikpa-engine/src/rule-set.test.ts`  
  **DoD:** Bobot, bucket overlap, rounding, assumption status, dan parameter money diuji.

- [x] **F6-03 â€” Implementasikan indikator Revisi DIPA.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/indicators/dipa-revision.ts`, `packages/ikpa-engine/src/indicators/dipa-revision.test.ts`  
  **DoD:** Eligibility, semester, non-kumulatif, trace, incomplete, dan golden score 80 lulus.

- [x] **F6-04 â€” Implementasikan Deviasi Halaman III DIPA.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/indicators/rpd-deviation.ts`, `packages/ikpa-engine/src/indicators/rpd-deviation.test.ts`  
  **DoD:** Janâ€“Nov, proporsi pagu, kurva rule set, zero denominator, dan rounding teruji.

- [x] **F6-05 — Implementasikan Penyerapan Anggaran.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/indicators/absorption.ts`, `packages/ikpa-engine/src/indicators/absorption.test.ts`  
  **DoD:** Kumulatif triwulan, target akun, cap 100, weighted result, dan golden 92,67 lulus.

- [x] **F6-06 — Implementasikan Belanja Kontraktual.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/indicators/contractual.ts`, `packages/ikpa-engine/src/indicators/contractual.test.ts`  
  **DoD:** Tiga komponen, bucket, kontrak dini, eligibility akun 53, termin, dan assumption warning teruji.

- [x] **F6-07 — Implementasikan Penyelesaian Tagihan.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/indicators/invoice-timeliness.ts`, `packages/ikpa-engine/src/indicators/invoice-timeliness.test.ts`  
  **Depends:** F0-03  
  **DoD:** Non-pegawai, H+17, kalender, boundary, dan golden 13/15 = 86,67 lulus.

- [x] **F6-08 — Implementasikan Pengelolaan UP/TUP.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/indicators/up-tup.ts`, `packages/ikpa-engine/src/indicators/up-tup.test.ts`  
  **DoD:** Komponen 50/25/25, weight 90/10, interval, setoran, KKP, incomplete, dan asumsi teruji.

- [x] **F6-09 â€” Implementasikan Capaian Output.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/indicators/output-achievement.ts`, `packages/ikpa-engine/src/indicators/output-achievement.test.ts`  
  **DoD:** Timeliness 30%, achievement 70%, confirmation, PCRO/TPCRO, Desember, dan zero case teruji.

- [x] **F6-10 â€” Implementasikan pengurang Dispensasi SPM.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/indicators/spm-dispensation.ts`, `packages/ikpa-engine/src/indicators/spm-dispensation.test.ts`  
  **DoD:** Permil, bucket boundaries, zero denominator, dan golden 24/5200 â†’ 0,75 lulus.

- [x] **F6-11 â€” Implementasikan orchestrator engine.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/calculate.ts`, `packages/ikpa-engine/src/calculate.test.ts`  
  **Depends:** F6-01â€“F6-10  
  **DoD:** Overlay scenario, seven scores, deduction, total, incomplete flag, rounding, dan determinisme teruji.

- [x] **F6-12 â€” Implementasikan recommendation ranking.** [Role: Domain Engine Agent]
  **Files:** `packages/ikpa-engine/src/recommendations.ts`, `packages/ikpa-engine/src/recommendations.test.ts`  
  **DoD:** Weight Ã— gap Ã— urgency, stable tie-break, missing data, dan deep-link key teruji.

## 11. Fase 7 â€” Database dan Backend Foundation

- [x] **F7-01 — Pasang dependency backend yang disetujui.** [Role: Database Agent]
  **Files:** `package.json`, `package-lock.json`  
  **Depends:** F0-08  
  **DoD:** Drizzle/Neon, Zod, decimal, auth, queue, email, import/export dependency terpasang tanpa duplicate runtime.

- [x] **F7-02 — Konfigurasi environment tervalidasi.** [Role: DevOps Agent]
  **Files:** `.env.example`, `apps/web/src/env.server.ts`  
  **DoD:** Public/server secret dipisah, startup gagal jelas bila env wajib tidak ada, dan tidak ada nilai rahasia di repo.

- [x] **F7-03 — Konfigurasi Drizzle dan client Neon.** [Role: Database Agent]
  **Files:** `packages/db/drizzle.config.ts`, `packages/db/src/client.ts`  
  **DoD:** Generate/migrate dapat dijalankan pada database kosong dan koneksi server-only.

- [x] **F7-04 — Buat enum dan tabel identitas/scope.** [Role: Database Agent]
  **Files:** `packages/db/src/schema/enums.ts`, `packages/db/src/schema/identity.ts`  
  **DoD:** `kppn_scopes`, `organizations`, `users`, `user_accesses` beserta check/unique/index sesuai ERD.

- [x] **F7-05 — Buat tabel rule set, policy, dan kalender.** [Role: Database Agent]
  **Files:** `packages/db/src/schema/policy.ts`, `packages/db/src/schema/workdays.ts`  
  **Depends:** F0-04–F0-06  
  **DoD:** Versioning final, effective resolver support, immutable published policy, dan JSONB columns terdefinisi.

- [x] **F7-06 — Buat tabel fiscal year, budget, dan revisi.** [Role: Database Agent]
  **Files:** `packages/db/src/schema/fiscal-years.ts`, `packages/db/src/schema/budget-revisions.ts`  
  **DoD:** FK, numeric, dates, soft delete, unique active rows, dan index tersedia.

- [x] **F7-07 — Buat tabel RPD dan realisasi.** [Role: Database Agent]
  **File:** `packages/db/src/schema/rpd-realizations.ts`  
  **DoD:** Month/account constraints, numeric precision, soft-delete uniqueness, dan index tersedia.

- [x] **F7-08 — Buat tabel kontrak dan SPM-LS.** [Role: Database Agent]
  **Files:** `packages/db/src/schema/contracts.ts`, `packages/db/src/schema/spm-ls.ts`  
  **DoD:** Referential fields, payment type, soft delete, uniqueness, dan deadline query index tersedia.

- [x] **F7-09 — Buat tabel UP/TUP dan KKP.** [Role: Database Agent]
  **Files:** `packages/db/src/schema/up-tup.ts`, `packages/db/src/schema/kkp.ts`  
  **DoD:** Transaction type, dates, numeric precision, monthly uniqueness, dan index tersedia.

- [x] **F7-10 — Buat tabel output dan SPM Q4.** [Role: Database Agent]
  **Files:** `packages/db/src/schema/output-reports.ts`, `packages/db/src/schema/spm-q4.ts`  
  **DoD:** Range checks, confirmation, Q4 validation boundary, uniqueness, dan index tersedia.

- [x] **F7-11 — Buat tabel simulation dan snapshot.** [Role: Database Agent]
  **Files:** `packages/db/src/schema/simulations.ts`, `packages/db/src/schema/score-snapshots.ts`  
  **Depends:** F0-06  
  **DoD:** Simulation type, parent snapshot lineage, override patch JSONB, snapshot immutability, input hash, dan index tersedia.

- [x] **F7-12 — Buat tabel reminder config dan delivery.** [Role: Database Agent]
  **Files:** `packages/db/src/schema/reminder-configs.ts`, `packages/db/src/schema/notification-deliveries.ts`  
  **DoD:** Unique config, idempotency key, scheduling index, attempts, status, payload, dan immutable version tersedia.

- [x] **F7-13 — Buat tabel import dan audit.** [Role: Database Agent]
  **Files:** `packages/db/src/schema/import-jobs.ts`, `packages/db/src/schema/audit-logs.ts`  
  **DoD:** Import lifecycle, error report, append-only audit fields, request ID, actor, before/after, dan index tersedia.

- [x] **F7-14 — Buat relations dan schema barrel.** [Role: Database Agent]
  **Files:** `packages/db/src/schema/relations.ts`, `packages/db/src/schema/index.ts`  
  **Depends:** F7-04–F7-13  
  **DoD:** Semua relasi ERD dapat di-query dan tidak menggantikan authorization guard.

- [x] **F7-15 — Generate dan review migration awal.** [Role: Database Agent]
  **Scope:** Generated Drizzle migration + metadata  
  **Depends:** F7-14  
  **DoD:** Urutan FK valid, migration kosong lulus, constraint/index cocok ERD/ADR, dan rollback strategy terdokumentasi.

- [x] **F7-16 — Buat seed minimum 2026.** [Role: Database Agent]
  **Scope:** Seed scope, dua admin, satker, operator, fiscal year, rule set, policy, dan kalender  
  **Depends:** F0-02, F7-15  
  **DoD:** Seed idempotent, parameter belum valid diberi `needs_verification`, dan tidak membuat mandatory tanpa keputusan formal.

## 12. Fase 8 â€” Authentication dan Access Control

- [x] **F8-01 — Pasang Clerk provider dan middleware global.** [Role: Auth & Access Agent]
  **Files:** `apps/web/src/start.ts`, `apps/web/src/routes/__root.tsx`  
  **Depends:** F7-02  
  **DoD:** Clerk middleware aktif untuk request, provider tersedia, route tetap public sampai guard diterapkan.

- [x] **F8-02 — Implementasikan sinkronisasi user Clerk.** [Role: Auth & Access Agent]
  **Files:** `packages/access-control/src/sync-user.ts`, `packages/access-control/src/sync-user.test.ts`  
  **DoD:** Verified identity di-upsert aman dan perubahan email memiliki aturan konflik.

- [x] **F8-03 — Implementasikan access resolver.** [Role: Auth & Access Agent]
  **Files:** `packages/access-control/src/access-resolver.ts`, `packages/access-control/src/access-resolver.test.ts`  
  **Depends:** F0-09, F7-04  
  **DoD:** Unauthorized, satu/multi operator, admin precedence/switching, inactive mapping, dan structured context teruji.

- [x] **F8-04 — Implementasikan scope guard.** [Role: Auth & Access Agent]
  **Files:** `packages/access-control/src/scope-guard.ts`, `packages/access-control/src/scope-guard.test.ts`  
  **DoD:** Operator org isolation dan Admin KPPN scope isolation memiliki positive/negative tests.

- [x] **F8-05 — Terapkan route guard Operator.** [Role: Auth & Access Agent]
  **Files:** `apps/web/src/routes/operator/route.tsx`, `apps/web/src/routeTree.gen.ts`  
  **Depends:** F8-03  
  **DoD:** `beforeLoad` memverifikasi auth server-side dan redirect tidak membocorkan data.

- [x] **F8-06 — Terapkan route guard Admin.** [Role: Auth & Access Agent]
  **Files:** `apps/web/src/routes/admin-kppn/route.tsx`, `apps/web/src/routeTree.gen.ts`  
  **Depends:** F8-03  
  **DoD:** Hanya admin aktif dengan scope valid dapat merender area Admin.

- [x] **F8-07 — Implementasikan mutasi akses dan proteksi admin terakhir.** [Role: Auth & Access Agent]
  **Scope:** Transaction, lock/count, CRUD mapping, audit, structured error  
  **Depends:** F7-13, F8-04  
  **DoD:** Tidak mungkin menghasilkan scope tanpa admin aktif; seluruh perubahan atomik dan teraudit.

## 13. Fase 9 â€” Backend Domain Operasional

- [x] **F9-01 â€” Buat helper audit mutation.** [Role: Backend Domain Agent]
  **Files:** `apps/web/src/server/audit/write-audit.ts`, `apps/web/src/server/audit/write-audit.test.ts`  
  **DoD:** Actor, scope, before/after redacted, entity, version, policy, request ID tersimpan dalam transaksi pemanggil.

- [x] **F9-02 â€” Buat query/mutation fiscal year dan settings.** [Role: Backend Domain Agent]
  **Files:** `apps/web/src/server/domains/settings.queries.ts`, `apps/web/src/server/domains/settings.mutations.ts`  
  **Depends:** F8-04, F9-01  
  **DoD:** Scoped read/update, timezone/BLU/target validation, uniqueness, dan audit tersedia.

- [x] **F9-03 â€” Buat query/mutation Pagu & Revisi.** [Role: Backend Domain Agent]
  **Files:** `apps/web/src/server/domains/budget-revisions.queries.ts`, `apps/web/src/server/domains/budget-revisions.mutations.ts`  
  **DoD:** CRUD scoped, rule-set eligibility preview, soft delete, validation, dan audit tersedia.

- [x] **F9-04 â€” Buat query/mutation RPD & Realisasi.** [Role: Backend Domain Agent]
  **Files:** `apps/web/src/server/domains/rpd-realization.queries.ts`, `apps/web/src/server/domains/rpd-realization.mutations.ts`  
  **DoD:** Upsert bulanan, batch edit, scoped uniqueness, decimal-safe, soft delete, dan audit tersedia.

- [x] **F9-05 â€” Buat query/mutation Kontrak & Tagihan.** [Role: Backend Domain Agent]
  **Files:** `apps/web/src/server/domains/contracts-invoices.queries.ts`, `apps/web/src/server/domains/contracts-invoices.mutations.ts`  
  **DoD:** Same-fiscal-year relation, H+17 projection, eligibility, CRUD scoped, soft delete, dan audit tersedia.

- [x] **F9-06 â€” Buat query/mutation UP/TUP & KKP.** [Role: Backend Domain Agent]
  **Files:** `apps/web/src/server/domains/up-tup-kkp.queries.ts`, `apps/web/src/server/domains/up-tup-kkp.mutations.ts`  
  **DoD:** Type/date/reference validation, monthly KKP, scoped CRUD, soft delete, dan audit tersedia.

- [x] **F9-07 â€” Buat query/mutation Capaian Output.** [Role: Backend Domain Agent]
  **Files:** `apps/web/src/server/domains/output-achievement.queries.ts`, `apps/web/src/server/domains/output-achievement.mutations.ts`  
  **DoD:** Range, confirmation, deadline, unique month/RO, scoped CRUD, soft delete, dan audit tersedia.

- [x] **F9-08 â€” Buat query/mutation SPM Dispensasi.** [Role: Backend Domain Agent]
  **Files:** `apps/web/src/server/domains/spm-dispensation.queries.ts`, `apps/web/src/server/domains/spm-dispensation.mutations.ts`  
  **DoD:** Q4 validation, ratio preview, scoped CRUD, soft delete, dan audit tersedia.

- [x] **F9-09 â€” Buat service kalkulasi dan snapshot.** [Role: Backend Domain Agent]
  **Scope:** Load scoped input, resolve rule set/calendar, call pure engine, hash input, persist immutable snapshot  
  **Depends:** F6-11, F7-11, F9-02â€“F9-08  
  **DoD:** Actual/forecast/scenario tidak saling menimpa; snapshot lama tidak dihitung ulang.

- [x] **F9-10 â€” Buat query monitoring Admin KPPN.** [Role: Backend Domain Agent]
  **Scope:** Dashboard aggregate, organization list/detail read-only, risk, completeness, snapshot, reminder  
  **Depends:** F8-04, F9-09  
  **DoD:** Semua query terbatasi `kppn_scope_id`, paginated, terindeks, dan tidak menyediakan mutasi data operasional.

## 14. Fase 10 â€” Policy, Reminder, Scheduler, dan Email

- [x] **F10-01 â€” Implementasikan workday calendar.** [Role: Policy & Reminder Agent]
  **Files:** `packages/policy-reminder/src/workday-calendar.ts`, `packages/policy-reminder/src/workday-calendar.test.ts`  
  **Depends:** F0-03, F0-04  
  **DoD:** Add/subtract/count, weekend, holiday, explicit working day, boundary, dan timezone teruji.

- [x] **F10-02 â€” Implementasikan rule set resolver.** [Role: Policy & Reminder Agent]
  **Files:** `packages/policy-reminder/src/rule-set-resolver.ts`, `packages/policy-reminder/src/rule-set-resolver.test.ts`  
  **Depends:** F0-06  
  **DoD:** Year/effective date, overlap rejection, retired fallback, dan no-rule error teruji.

- [x] **F10-03 â€” Implementasikan deadline calculator.** [Role: Policy & Reminder Agent]
  **Scope:** DSL parser/evaluator dan tests seluruh event 2026  
  **Depends:** F10-01  
  **DoD:** Workday/calendar/event/schedule formula deterministic, bounded, dan tidak mengeksekusi JavaScript bebas.

- [x] **F10-04 â€” Implementasikan Compliance Guard.** [Role: Policy & Reminder Agent]
  **Files:** `packages/policy-reminder/src/compliance-guard.ts`, `packages/policy-reminder/src/compliance-guard.test.ts`  
  **Depends:** F0-05  
  **DoD:** Mandatory, allowed lead, deadline, required recipients, overrides, channel, dan actionable errors teruji.

- [x] **F10-05 â€” Implementasikan idempotency key dan scheduler.** [Role: Policy & Reminder Agent]
  **Scope:** Eligibility, timezone schedule, unique insert, due delivery selection, re-evaluation  
  **Depends:** F10-02â€“F10-04  
  **DoD:** Replay aman, tidak ada duplikat, rule set version tersimpan, dan pending schedule dapat dievaluasi ulang.

- [x] **F10-06 â€” Buat template email reminder.** [Role: Policy & Reminder Agent]
  **Files:** `apps/web/src/emails/reminder-email.tsx`, `apps/web/src/emails/reminder-email.test.tsx`  
  **DoD:** Event, satker, deadline/type hari, action, secure link, source/version, dan sanitized custom message tersedia.

- [x] **F10-07 â€” Buat template digest dan escalation.** [Role: Policy & Reminder Agent]
  **Files:** `apps/web/src/emails/digest-email.tsx`, `apps/web/src/emails/escalation-email.tsx`  
  **DoD:** Grouping, priority, deadline, required context, text fallback, dan no-sensitive-log rules tersedia.

- [x] **F10-08 â€” Buat endpoint QStash daily/send.** [Role: Policy & Reminder Agent]
  **Scope:** Dua endpoint signed, batch limit, request ID, retry, status transition, Resend call  
  **Depends:** F10-05â€“F10-07  
  **DoD:** Signature invalid ditolak; replay idempotent; error aman dicatat; success/failed status konsisten.

- [x] **F10-09 â€” Buat mutasi Rule Set dan publish workflow.** [Role: Policy & Reminder Agent]
  **Scope:** Draft/validate/diff/publish/retire, audit, transaction, schedule re-evaluation  
  **Depends:** F6-02, F10-02, F10-05  
  **DoD:** Published immutable, source/change notes wajib, verification warning, dan snapshot historis tidak berubah.

- [x] **F10-10 â€” Buat mutasi konfigurasi reminder satker.** [Role: Policy & Reminder Agent]
  **Files:** `apps/web/src/server/reminders/config.queries.ts`, `apps/web/src/server/reminders/config.mutations.ts`  
  **Depends:** F10-04  
  **DoD:** Preview server-authoritative, reset default, required recipients, audit, dan invalid policy rejection tersedia.

- [x] **F10-11 â€” Buat retry delivery Admin.** [Role: Policy & Reminder Agent]
  **Files:** `apps/web/src/server/reminders/delivery.queries.ts`, `apps/web/src/server/reminders/delivery.mutations.ts`  
  **DoD:** Hanya failed delivery dalam scope, attempt trace, derived idempotency, confirmation data, dan audit tersedia.

## 15. Fase 11 â€” Integrasi Frontendâ€“Backend Bertahap

> Pada fase ini mock service diganti per domain. Mock tetap dipertahankan untuk component test dan demo scenario.

- [x] **F11-01 â€” Integrasikan auth, routing, dan active context.** [Role: Auth & Access Agent]
  **Scope:** Sign-in, access pending, org picker, Operator/Admin guard, context header  
  **Depends:** F5-05, F8-01â€“F8-06  
  **DoD:** Seluruh jalur akses nyata menggantikan dummy tanpa mengubah layout yang sudah diterima.

- [x] **F11-02 — Integrasikan Pengaturan Satker.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/settings.tsx`, `apps/web/src/services/settings-service.ts`  
  **Depends:** F9-02  
  **DoD:** Load/save/error/audit feedback nyata; UI tidak mengakses DB langsung.

- [x] **F11-03 — Integrasikan Pagu & Revisi.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/budget-revisions.tsx`, `apps/web/src/services/budget-revisions-service.ts`  
  **Depends:** F9-03  
  **DoD:** CRUD, eligibility, optimistic policy, structured errors, dan invalidation bekerja.

- [x] **F11-04 — Integrasikan RPD & Realisasi.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/rpd-realization.tsx`, `apps/web/src/services/rpd-realization-service.ts`  
  **Depends:** F9-04  
  **DoD:** Batch save, dirty state, server validation, decimal display, dan refresh impact bekerja.

- [x] **F11-05 — Integrasikan Kontrak & Tagihan.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/contracts-invoices.tsx`, `apps/web/src/services/contracts-invoices-service.ts`  
  **Depends:** F9-05  
  **DoD:** CRUD, relation validation, deadline status, risk detail, dan deep-link bekerja.

- [x] **F11-06 — Integrasikan UP/TUP & KKP.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/up-tup-kkp.tsx`, `apps/web/src/services/up-tup-kkp-service.ts`  
  **Depends:** F9-06  
  **DoD:** CRUD, interval validation, monthly KKP, status, dan refresh impact bekerja.

- [x] **F11-07 — Integrasikan Capaian Output.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/output-achievement.tsx`, `apps/web/src/services/output-achievement-service.ts`  
  **Depends:** F9-07  
  **DoD:** CRUD, confirmation, deadline, eligibility, dan incomplete CTA bekerja.

- [x] **F11-08 — Integrasikan SPM Dispensasi.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/data/spm-dispensation.tsx`, `apps/web/src/services/spm-dispensation-service.ts`  
  **Depends:** F9-08  
  **DoD:** CRUD, Q4 validation, ratio, deduction preview, dan risk state bekerja.

- [x] **F11-09 — Integrasikan Simulasi & Snapshot.** [Role: Frontend Operator Agent]
  **Scope:** Simulation, history, compare, formula trace, stale version, scenario overlay  
  **Depends:** F9-09  
  **DoD:** Actual tidak termutasi oleh scenario; save snapshot immutable; result sama dengan golden engine.

- [x] **F11-10 — Integrasikan Dashboard Operator, Analisis, dan Rekomendasi.** [Role: Frontend Operator Agent]
  **Scope:** Dashboard aggregates, trends, deadlines, incomplete data, recommendations  
  **Depends:** F11-03–F11-09  
  **DoD:** Semua CTA menuju sumber data benar dan state estimasi transparan.

- [x] **F11-11 — Integrasikan Reminder Center.** [Role: Frontend Operator Agent]
  **Scope:** List/detail/config/preview/save/reset/audit  
  **Depends:** F10-10  
  **DoD:** Client tidak dapat melewati Compliance Guard dan jadwal preview sama dengan hasil server.

- [x] **F11-12 — Integrasikan monitoring Admin.** [Role: Frontend Admin Agent]
  **Scope:** Dashboard, organization list/detail, risk/reminder, delivery retry  
  **Depends:** F9-10, F10-11  
  **DoD:** Scope isolation, read-only operational detail, pagination/filter, dan retry audit bekerja.

- [x] **F11-13 — Integrasikan Admin Policy.** [Role: Frontend Admin Agent]
  **Scope:** Rule set list/editor/diff/publish, policy, workdays, history  
  **Depends:** F10-09  
  **DoD:** Published read-only, preview impact, source required, validation, confirmation, dan version history bekerja.

- [x] **F11-14 — Integrasikan Audit Log dan Manajemen Akses.** [Role: Frontend Admin Agent]
  **Scope:** Audit filters/detail dan access CRUD/protection  
  **Depends:** F8-07, F9-01  
  **DoD:** Last-admin error jelas, before/after redacted, dan seluruh aksi terbatasi scope.

## 16. Fase 12 â€” Import, Export, dan Laporan

- [x] **F12-01 â€” Buat schema template dan parser CSV/XLSX per domain.** [Role: Import & Export Agent]
  **Scope:** Enam domain, header/type/reference validation, formula injection defense, error cap  
  **Depends:** F0-08, F9-03â€“F9-08  
  **DoD:** Parser tidak menulis DB dan menghasilkan preview/error terstruktur yang sama dengan kontrak UI.

- [x] **F12-02 â€” Implementasikan upload dan preview import.** [Role: Import & Export Agent]
  **Scope:** MIME/size validation, temporary storage, sync/async threshold, job creation, scoped preview  
  **Depends:** F12-01  
  **DoD:** 10 MB/10.000 row rules diterapkan atau disesuaikan ADR; file tidak menjadi URL publik permanen.

- [x] **F12-03 â€” Implementasikan commit import.** [Role: Import & Export Agent]
  **Scope:** Batch transaction, valid-row-only policy, duplicate handling, audit, idempotency  
  **Depends:** F12-02  
  **DoD:** Tidak ada write sebelum konfirmasi; partial/batch semantics terdokumentasi dan teruji.

- [x] **F12-04 â€” Buat endpoint QStash import.** [Role: Import & Export Agent]
  **Files:** `apps/web/src/routes/api/jobs/import/process.ts`, `apps/web/src/server/import/process-job.ts`  
  **Depends:** F12-02  
  **DoD:** Signature, replay, status transition, stuck job handling, dan safe error tersedia.

- [x] **F12-05 â€” Integrasikan UI Import.** [Role: Frontend Operator Agent]
  **Files:** `apps/web/src/routes/operator/import.tsx`, `apps/web/src/services/import-service.ts`  
  **Depends:** F12-03, F12-04  
  **DoD:** Upload, polling, preview, errors, confirm, cancel, completion, dan retry sesuai backend.

- [x] **F12-06 â€” Implementasikan export XLSX Operator.** [Role: Import & Export Agent]
  **Files:** `apps/web/src/server/exports/operator-xlsx.ts`, `apps/web/src/server/exports/operator-xlsx.test.ts`  
  **DoD:** Scoped data, filter, score/indicator/risk/recommendation, metadata, disclaimer, version, dan injection defense teruji.

- [x] **F12-07 â€” Implementasikan export PDF Operator.** [Role: Import & Export Agent]
  **Files:** `apps/web/src/server/exports/operator-pdf.tsx`, `apps/web/src/server/exports/operator-pdf.test.tsx`  
  **DoD:** Executive summary, chart-safe fallback, period, print time, disclaimer, dan rule set version tersedia.

- [x] **F12-08 â€” Implementasikan export agregat Admin.** [Role: Import & Export Agent]
  **Scope:** XLSX/PDF agregat dan detail read-only dengan KPPN scope  
  **DoD:** Filter tercantum, data lintas scope tidak mungkin masuk, dan large export strategy teruji.

- [x] **F12-09 â€” Integrasikan UI laporan Operator/Admin.** [Role: Frontend Foundation Agent]
  **Scope:** Preview, request, authenticated download, progress, error, filename  
  **Depends:** F12-06â€“F12-08  
  **DoD:** Tidak ada permanent public URL dan hasil cocok dengan filter UI.

## 17. Fase PRE-F13 — Koreksi IA Operator

Jangan mulai F13 sebelum CORR-01 s.d. CORR-05 selesai.
Route lama jangan dihapus. IA domain-centric diarsip di docs/future_plan.md.

- [x] **CORR-00 — Arsipkan IA lama ke future_plan dan kunci keputusan di BACKLOG.** [Role: Technical Writer / Product]
  **Files:** `docs/future_plan.md`, `docs/BACKLOG.md`, `docs/TASK-LIST-Simulator-IKPA.md`
  **DoD:** Bagian Import tidak tertimpa. Baris CORR-00..06 ada di backlog. Navigation belum diubah. Selesai 2026-09-05.

- [x] **CORR-01 — Ubah navigasi Operator sesuai sidebar 8 indikator + Reminder + Lainnya.** [Role: Frontend Operator Agent]
  **File:** `apps/web/src/components/layout/operator-navigation.tsx`
  **Depends:** CORR-00
  **DoD:** Nama menu persis dokumen PRE-F13. Import tidak tampil. Route lama tetap. Admin nav tidak disentuh. Selesai 2026-09-05.

- [x] **CORR-02 — Workspace Penyerapan (actual YTD terkunci, sisa tahun editable, skor via engine).** [Role: Frontend Operator Agent]
  **Depends:** CORR-01
  **DoD:** Actual tidak tertimpa. Target dari rule set. ?/drawer rumus singkat ada. Selesai 2026-09-05.

- [x] **CORR-03 — Workspace Deviasi Halaman III (Jan–Nov; pagu dari sumber yang sama dengan Penyerapan).** [Role: Frontend Operator Agent]
  **Depends:** CORR-02
  **DoD:** Skor via engine. Desember tidak dihitung. ?/drawer ada. Selesai 2026-09-05.

- [x] **CORR-04 — Workspace UP/TUP & KKP (reuse panel GUP/KKP; reminder GUP/PTUP wajib).** [Role: Frontend Operator Agent]
  **Depends:** CORR-03
  **DoD:** Lib assumptions tidak dihapus. Tab data actual tetap. ?/drawer ada. Selesai 2026-09-05.

- [x] **CORR-05 — Dashboard merakit 8 baris, 5 rekomendasi, Simpan skenario IKPA.** [Role: Frontend Operator Agent]
  **Depends:** CORR-04
  **DoD:** Estimasi jika ada indikator kosong. CTA Lihat semua boleh ke /operator/analysis. Bukan menu Skenario gabungan. Selesai 2026-09-05.

- [x] **CORR-06 — Strip reminder + rekomendasi kontekstual di Tagihan dan Output.** [Role: Frontend Operator Agent]
  **Depends:** CORR-05
  **DoD:** H+17 dan 5 hari kerja wajib tampil. Bukan kalkulator opsional. Selesai 2026-09-05.

- [x] **CORR-A-00 — Bekukan kontrak: Admin monitor 8 indikator + reminder wajib (parkir).** [Role: Frontend Admin Agent]
  **Depends:** CORR-01..05 [x] + docs/operator-freeze.md
  **Syarat:** CORR-01
  **DoD:** Read-only. Tanpa sel kuning. `assertAdminKppnScope` di setiap query. Tanpa mutasi operasional.

- [x] **CORR-A-01 — Dashboard Admin agregat 8 baris + deadline wajib (parkir).** [Role: Frontend Admin Agent]
  **Depends:** CORR-01..05 [x] + docs/operator-freeze.md
  **Syarat:** CORR-02..04
  **DoD:** Read-only. Tanpa sel kuning. `assertAdminKppnScope` di setiap query. Tanpa mutasi operasional.

- [x] **CORR-A-02 — Daftar satker: 8 skor, gap, actual vs proyeksi (parkir).** [Role: Frontend Admin Agent]
  **Depends:** CORR-01..05 [x] + docs/operator-freeze.md, CORR-A-01
  **Syarat:** Loader bukan mock
  **DoD:** Read-only. Tanpa sel kuning. `assertAdminKppnScope` di setiap query. Tanpa mutasi operasional.

- [x] **CORR-A-03 — Detail satker read-only `/admin-kppn/organizations/:orgId` (parkir).** [Role: Frontend Admin Agent]
  **Depends:** CORR-01..05 [x] + docs/operator-freeze.md, CORR-A-02
  **DoD:** Read-only. Tanpa sel kuning. `assertAdminKppnScope` di setiap query. Tanpa mutasi operasional.

- [x] **CORR-A-04 — Monitoring reminder mandatory (parkir).** [Role: Frontend Admin Agent]
  **Depends:** CORR-01..05 [x] + docs/operator-freeze.md
  **Syarat:** Policy backend ada
  **DoD:** Read-only. Tanpa sel kuning. `assertAdminKppnScope` di setiap query. Tanpa mutasi operasional.

- [x] **CORR-A-05 — Policy, kalender, akses, audit tetap (parkir).** [Role: Frontend Admin Agent]
  **Depends:** CORR-01..05 [x] + docs/operator-freeze.md, CORR-A-01..03
  **DoD:** Read-only pada data transaksi operasional satker (tanpa sel kuning, tanpa mutasi operasional). Mutasi administratif yang sah (policy/rule set, mapping akses, retry delivery) server-authoritative, dibatasi `assertAdminKppnScope`, teraudit, dan proteksi admin aktif terakhir ditegakkan. Selesai 2026-09-09.

## 18. Fase 13 — Quality, Security, Deployment, dan UAT

> **Mode Fase 13:** verification-first dan behavior-preserving. Jangan melakukan redesign UI, mengubah IA 8 indikator, formula IKPA, actual/what-if, Slot A/B/C, atau reminder mandatory tanpa defect yang dapat direproduksi dan requirement v2 yang eksplisit. Hindari refactor lintas folder dan major dependency upgrade kecuali terbukti wajib untuk security/deployment. Setiap perubahan perilaku wajib memiliki regression test dan bukti sebelum/sesudah.
>
> **Depends:** PRE-F13 CORR-00..06 + CORR-A-00..05. Jangan mulai task F13 selain F13-00 sebelum CORR-00..06, CORR-A-00..05, dan kontrak aktif Revisi v2 siap; checkbox F13 tetap kosong sampai entry gate lulus.
>
> **Pengecualian ADR-008 (2026-11-15):** penggantian dependency dan perubahan lintas folder diizinkan hanya untuk task MIG-01–MIG-07 karena merupakan syarat deployment di server Indonesia. F13-09, F13-10, dan F13-11 ditulis ulang untuk infrastruktur VPS; F13-13 dijalankan setelah MIG-07 dan UIFIX yang disetujui selesai. Perubahan perilaku produk tetap dilarang di luar jalur UIFIX.

- [x] **F13-00 — Bekukan kontrak rilis dan baseline aplikasi.** [Role: Release Readiness Agent]
  **Scope:** Kontrak `docs/revisi-v2`, acceptance criteria aktif, traceability, baseline typecheck/test/lint/build/smoke, runtime mock/fallback, dependency manifest, dan E2E harness.
  **DoD:** `docs/revisi-v2/ACCEPTANCE-CRITERIA.md` menjadi rujukan UAT; seluruh discrepancy memiliki task/status/owner; jumlah test dan workspace tercatat; tidak ada redesign atau perubahan formula; production blocker terinventarisasi. Selesai 2026-09-09: typecheck, Vitest 42 file/291 test, lint 0 error/86 warning, production build, dan E2E smoke desktop/mobile 2/2 lulus; smoke memakai Chrome lokal karena browser bundled gagal diunduh akibat jaringan.

- [x] **F13-01 â€” Lengkapi unit test seluruh pure modules.** [Role: QA Agent]
  **Scope:** Engine, rule parser, workday, deadline, compliance, scheduler, access, import parser, serta seluruh test workspace web.
  **DoD:** `npm run test` menjalankan semua workspace termasuk web; branch kritis dan boundary regulasi tercakup; golden tests wajib lulus. Selesai 2026-09-09: workspace test configuration diperbaiki agar E2E tidak ikut Vitest dan seluruh package menemukan test-nya; ditambahkan coverage pure utility/scheduler/workday serta production delivery/import guards; rounding negatif fixed-point diperbaiki dari `--1.24` menjadi `-1.24`; 46 file/309 test lulus.

- [x] **F13-02 â€” Buat integration test tenant isolation.** [Role: QA Agent]
  **Scope:** Seluruh ServerFn query/mutation Operator/Admin, Operator XLSX export, import/job, QStash, delivery retry, dan cross-tenant/cross-KPPN IDs. PDF Operator dan ekspor Admin retired dari scope aktif berdasarkan keputusan 2026-09-10; route lama hanya boleh menjadi stub fail-safe tanpa mock.
  **DoD:** Read/write lintas satker/scope selalu ditolak tanpa data leakage pada error atau payload. Selesai 2026-09-10: 82 ServerFn aktif tercakup oleh 14 file/92 authenticated HTTP integration tests dengan Clerk dan Neon test nyata; fixture peer dibersihkan dan seluruh quality gate lulus.

- [x] **F13-03 â€” Buat integration test policy/reminder.** [Role: QA Agent]
  **Scope:** Publish/re-evaluate, mandatory lock, Tagihan H+17, Output lima hari kerja, GUP/PTUP, workday, idempotency, retry, stale snapshot, dan policy version.
  **DoD:** V2-AC-17..21 lulus pada database test; delivery replay tidak menggandakan notifikasi. Selesai 2026-09-12: policy/reminder tests dan probe QStash + Resend remote lulus setelah callback memakai raw body serta URL publik kanonis.

- [x] **F13-04 â€” Buat E2E Operator.** [Role: QA Agent]
  **Scope:** Login, navigasi 8 indikator, actual/proyeksi, what-if tanpa mutasi actual, Slot A/B/C, sinkronisasi nama, Dashboard 8 indikator, parity Dashboardâ€“Riwayat, compare Evaluasi bulanan dengan skenario, mandatory reminder, dan Operator XLSX export sesuai konteks.
  **DoD:** Skenario Playwright terisolasi lulus pada Chromium desktop dan Mobile Chrome dengan data tenant terisolasi; screenshot/trace tersedia saat gagal.
  **Evidence 2026-09-13:** Runner authenticated Clerk/Neon `scripts/run-f13-04-e2e.mjs` lulus 12/12; dashboard, 8 workspace, what-if + Slot B, parity/compare bulanan+scenario, mandatory reminder, dan Operator XLSX terverifikasi.

- [x] **F13-05 â€” Buat E2E Admin KPPN.** [Role: QA Agent]
  **Scope:** Login, agregat 8 indikator, skor/gap/sumber aktual-proyeksi-kosong, detail read-only, mandatory reminder, access, publish policy, failed delivery retry, cross-scope rejection, dan audit. Ekspor Admin tidak termasuk scope aktif.
  **DoD:** Tidak ada kontrol mutasi operasional/sel kuning; last-admin protection, scope, audit, snapshot immutability, dan Admin V2-AC-22..23 terverifikasi.

  **Evidence 2026-09-13:** Runner authenticated Clerk/Neon `scripts/run-f13-05-e2e.mjs` lulus 12/12 pada Chromium desktop + Mobile Chrome; agregat 8 indikator, sumber aktual/proyeksi/kosong, scope/detail read-only, peer rejection tanpa leakage, failed delivery retry + audit, last-admin protection, dan policy editor production fail-safe terverifikasi. Ekspor Admin tetap retired.

- [x] **F13-06 â€” Lakukan security review aplikasi.** [Role: Security Agent]
  **Scope:** Auth/session, tenant isolation, upload, export signature/MIME, runtime mock/fallback, webhook, SSR data, XSS, CSV injection, secrets, dependency manifest, rate limits.
  **DoD:** Tidak ada critical/high terbuka; production tidak mengembalikan mock sukses atau file palsu; medium memiliki owner dan due date.

  **Evidence 2026-09-13:** Review source dan authenticated isolation evidence selesai; production fallback/provider/import/export fail-closed. Perbaikan webhook Clerk memverifikasi raw-body HMAC digest, secret `whsec_`/signing-secret, dan replay timestamp; 3 regression test lulus. Drizzle 0.45.2 dan Vitest UI 4.1.11 menghapus critical/high dependency finding. Audit resmi exit 0 (tanpa critical/high), secret scan, migration check, workspace test 329, typecheck, lint, dan build lulus. Residual medium memiliki owner DevOps/Security dan due 2026-10-15: rate-limit provider route, `uuid` via ExcelJS, `esbuild` via drizzle-kit; generated-route drift diteruskan ke F13-08.

- [x] **F13-07 â€” Lakukan performance test.** [Role: QA Agent]
  **Scope:** Kalkulasi satu satker, dashboard agregat, 10k import, scheduler batch, export  
  **DoD:** Kalkulasi normal <500 ms atau bottleneck/mitigasi terdokumentasi; query plan index ditinjau.

  **Evidence 2026-09-14:** Runner `node --import tsx scripts/run-f13-07-performance.mjs` pada Neon test terisolasi lulus. Kalkulasi median 343,6 ms (3 sampel setelah warm-up), dashboard agregat 168,1 ms untuk 20 satker, parser CSV 10.000 baris 94,6 ms, scheduler event+planning 127,2 ms, dan Operator XLSX 110,7 ms. Delapan index scope/batch ditemukan; query plan direview dan Seq Scan pada tabel kecil dicatat sebagai perilaku low-cardinality. Runner membersihkan snapshot fixture dan tidak memanggil QStash/Resend. Coverage production-load, commit async 10k, dan EXPLAIN ANALYZE pada cardinality produksi masih menjadi prasyarat go-live.

- [x] **F13-08 â€” Konfigurasi CI quality gate.** [Role: DevOps Agent]
  **Files:** `.github/workflows/ci.yml`, `package.json`, `apps/web/tsr.config.json`
  **DoD:** `npm ci`, typecheck seluruh workspace, lint tanpa error, unit/golden termasuk web, integration, E2E smoke, production build, secret scan, generated-route check, dan migration check berjalan tanpa `continue-on-error` pada gate wajib.

  **Evidence 2026-09-14 QStash/Neon follow-up:** Rerun PR menerima DB credential terbaru dan sesi Clerk Admin, tetapi integration menemukan QStash signing key CI belum di-env, Admin Clerk belum mapped ke KPPN scope, dan satu settings denial assertion. Workflow menambahkan key fixture QStash non-produksi deterministik pada env sementara; F13-08 tetap Needs Fix.

  **Evidence 2026-09-14 remote follow-up:** PR Quality Gate `34814347631` menerima secret secara masked dan sesi Clerk Admin berhasil dibuat, tetapi authenticated integration gagal `password authentication failed` saat query Neon. Local `DATABASE_URL`/`DIRECT_URL` connection check lulus; F13-08 tetap Needs Fix sampai GitHub Neon credentials diperbarui dan PR rerun.

  **Evidence 2026-09-14 Admin follow-up:** Secret `F13_02_CLERK_ADMIN_USER_ID` tersedia dan workflow memetakan ID Admin secara eksplisit ke runner authenticated integration. Perubahan belum dipush; F13-08 tetap Needs Fix sampai PR rerun dan fixture integration lulus.

  **Evidence 2026-09-14 follow-up:** Lima repository secrets kini tersedia dan `.github/workflows/ci.yml` memakai nama secret tersebut. Perubahan mapping belum dipush; runner lokal tetap 84/92 test dengan 4 fixture failure, sehingga F13-08 masih Needs Fix.

  **Evidence 2026-09-14:** Workflow diperketat tanpa `continue-on-error`: authenticated integration membaca lima secret test `F13_02_*` melalui file sementara yang selalu dibersihkan, E2E CI memakai smoke publik terpisah, audit memakai registry resmi, dan `apps/web/tsr.config.json` menyelaraskan footer generator TanStack Start. Local `npm ci`, typecheck, workspace test (46 file/329 test), lint (0 error/78 warning), generated-route, migration, secret scan, build, dan smoke desktop/mobile (2/2) lulus. Runner integration lulus 84/92 test; 4 fixture test existing gagal sehingga F13-08 tetap Needs Fix. Remote PR belum dijalankan karena repository secrets test belum tersedia.

  **Evidence 2026-09-14 latest:** Remote PR Quality Gate `34815876027` menerima secret DB/Clerk dan lulus pemeriksaan signing key QStash setelah workflow memakai fixture CI deterministik; 12 file integration lulus, 1 skipped, dan tersisa 1 assertion settings serta fixture Admin yang belum memiliki mapping KPPN scope. Owner sudah memperbarui `DATABASE_URL`/`DIRECT_URL`; rerun berikutnya belum terkonfirmasi karena GitHub API mengalami TLS handshake timeout. F13-08 tetap Needs Fix.

  **Evidence 2026-09-14 completed:** Branch Neon test `f13-02-test-20260910` dilengkapi 18 fiscal year 2026 KPPN-032 yang hilang dan fixture reminder operator terverifikasi. Commit `d968677` menstabilkan fixture/denial Admin; Quality Gate `34852663681` pada head `31aea75` lulus seluruh job dengan 14 file integration passed, 1 QStash file skipped normal, dan 91 passed + 1 skipped dari 92 test.

### Sub-fase MIG — Migrasi ke Stack Self-Hosted di Indonesia (ADR-008)

> **Dasar:** `docs/adr/ADR-008-data-residency-self-hosted-stack.md`. Task MIG adalah task besar (lintas modul). Setiap task ditutup dengan `npm run typecheck`, `npm run test`, `npm run lint`, `npm run build`, dan pengecekan migration Drizzle dari database kosong; perilaku produk tidak boleh berubah.

- [x] **MIG-00 — Catat keputusan residensi data dan addendum dokumen.** [Role: Solution Architect]
  **Files:** `docs/adr/ADR-008-data-residency-self-hosted-stack.md`, addendum pada `docs/revisi-v2/{TSD,PRD,FSD,ERD}`, dokumen operasional terkait
  **DoD:** Setiap layanan luar negeri memiliki pengganti dan task; pengecualian mode Fase 13 dibatasi; F13-09..11 ditulis ulang; tidak ada kode aplikasi berubah. Selesai 2026-11-15 (docs only).

- [x] **MIG-01 — Ganti driver Neon dengan PostgreSQL standar.** [Role: Database Agent]
  **Evidence 2026-11-15:** `createDbClient` memakai satu `pg.Pool` per connection string (regression test `packages/db/src/client.test.ts`); 7 migration dan seed lulus pada PostgreSQL 16.15 kosong; 47 file/330 test, typecheck, lint, build, dan `check:migrations` lulus; dev server lokal melayani 12 halaman (1 publik, 8 Operator, 3 Admin) dengan status 200 dan koneksi berhenti di batas pool. Integration/E2E authenticated dan koneksi `pg` ke Neon tidak dijalankan (menunggu MIG-03/MIG-07).
  **Files:** `packages/db/src/client.ts`, `packages/db/package.json`, `packages/db/src/seed.ts`, `scripts/run-f13-*.mjs`
  **Depends:** MIG-00
  **DoD:** `createDbClient`/`createPoolDbClient` tetap diekspor dengan nama yang sama dan memakai `pg` + `drizzle-orm/node-postgres`; seluruh migration `packages/db/drizzle/*` berjalan dari database kosong pada PostgreSQL lokal; seed minimum lulus; `@neondatabase/serverless` tidak lagi diimpor; workspace test tetap hijau.

- [x] **MIG-02 — Jalankan aplikasi sebagai server Node dalam container.** [Role: DevOps Agent]
  **Evidence 2026-11-16:** preset `node-server` dikunci di `vite.config.ts`; `docker compose up` (Docker 29.9.3) menjalankan aplikasi + PostgreSQL 16.16 UTF8 + Caddy; 7 migration dan seed lulus dari database kosong di container; smoke publik 2/2 lewat Caddy; body 16 MB ditolak 413 dan 12 MB diteruskan (batas proxy 15 MB disetujui pemilik karena upload base64, batas berkas 10 MB tetap di aplikasi); audit browser 0 host pihak ketiga pada image, Clerk masih dipanggil pada build berkunci Clerk sampai MIG-03; typecheck, 47 file/330 test, lint, build, dan `check:migrations` lulus. Query aplikasi ke database di container dan upload nyata lewat proxy belum diuji (butuh sesi, menunggu MIG-03).
  **Files:** `apps/web/vite.config.ts`, `Dockerfile`, `docker-compose.yml`, konfigurasi reverse proxy, `.env.example`
  **Depends:** MIG-01
  **DoD:** Build memakai Nitro preset `node-server`; `docker compose up` menjalankan aplikasi + PostgreSQL lokal dan smoke publik desktop/mobile lulus; batas upload 10 MB diatur di reverse proxy; audit panggilan pihak ketiga dari browser (font, script, analytics) selesai dan hasilnya tercatat; tidak ada dependensi pada Vercel.

- [x] **MIG-03 — Ganti Clerk dengan Better Auth.** [Role: Auth & Access Agent]
  **Evidence 2026-11-24 (Completed):** pemilik meninjau layar masuk/daftar/reset dan panel Permintaan Akses, menyetujui dan menolak permintaan nyata; daftar ganda (email terdaftar atau satker ber-Operator) ditolak sebelum akun dibuat. `npm run check`, integration 100 + 2 skip, E2E Operator dan Admin 12/12 (build produksi, database uji terpisah). CI GitHub belum dijalankan (commit belum di-push). Rincian: DEVLOG Session 326.
  **Amandemen pemilik 2026-11-23 (masih Needs Fix):** layar masuk/daftar diubah (tombol mata, konfirmasi kata sandi, aturan huruf + angka) dan jalur akses diganti: daftar mandiri menjadi permintaan akses yang disetujui Admin KPPN, undangan membuat akun tanpa kata sandi yang diaktifkan lewat Lupa kata sandi, serta pesan "Email belum terdaftar" (FSD Addendum ADR-008 butir 8, migration `0008_access_requests`). Rincian: DEVLOG Session 324–325.
  **Evidence 2026-11-17 (Needs Fix, belum dicentang):** seluruh butir DoD terverifikasi lokal: daftar/masuk mandiri, OTP email saat daftar, reset, dan perangkat baru (6 digit, 10 menit, sekali pakai, ter-hash, batas percobaan dan kirim ulang), undangan opsional, onboarding kode + nama satker, blind guard, hard delete; `/api/webhooks/clerk`, `sso-callback`, dan `@clerk/*` dihapus. Typecheck, 45 file/320 test, lint, build, `check:migrations`, 8 migration dari database kosong lewat compose, integration 91 + 1 skip, E2E Operator dan Admin 12/12 pada image container. Task ditahan terbuka karena ADR-008 mensyaratkan penyedia SMTP dan DNS pengirim sebelum dinyatakan selesai; CI baru belum dijalankan di GitHub. Rincian dan residual: DEVLOG Session 313.
  **Files:** `apps/web/src/start.ts`, `apps/web/src/server/auth-session.server.ts`, `apps/web/src/server/admin-access.ts`, `apps/web/src/server/access.server.ts`, `apps/web/src/env.server.ts`, komponen `components/public/*` dan `components/auth/*`, `routes/__root.tsx`, `routes/admin-kppn/access.tsx`, `packages/db/src/schema/identity.ts` + migration, `packages/access-control/src/*`, fixture E2E dan integration test
  **Depends:** MIG-01, MIG-02; dikerjakan bersama MIG-05 karena OTP email adalah bagian alur login
  **Catatan keputusan 2026-11-16:** pemilik memilih undangan tanpa token; undangan diklaim saat penerima mendaftar dengan email itu dan memverifikasinya lewat OTP (FSD Addendum ADR-008 butir 7). Kata "bertoken" pada langkah (b) tidak berlaku lagi.
  **Langkah:** (a) desain skema identitas + addendum ERD; (b) server: sesi, middleware, daftar/masuk, undangan bertoken, hard delete satu transaksi; (c) UI masuk/daftar/lupa kata sandi dan Manajemen Akses; (d) fixture E2E, integration test, dan CI tanpa secret Clerk/Neon.
  **DoD:** Daftar dan masuk mandiri dengan email + kata sandi; kode OTP email diminta saat daftar, reset kata sandi, dan login dari perangkat yang belum dikenal (6 digit, ±10 menit, sekali pakai, ter-hash, dengan batas percobaan dan kirim ulang); tanpa aplikasi authenticator; undangan Admin opsional; onboarding kode + nama satker, satu Operator aktif per satker, slot admin, proteksi self/admin terakhir, dan blind guard tetap lulus test yang ada; `/api/webhooks/clerk` dan `sso-callback` dihapus; hash kata sandi dan token tidak pernah masuk log atau response; tidak ada impor `@clerk/*`.

- [x] **MIG-04 — Ganti QStash dengan scheduler di VPS.** [Role: Policy & Reminder Agent]
  **Evidence 2026-11-18:** endpoint `/api/jobs/reminders/{daily,send}` (path TSD §6.8) dan `/api/jobs/import/process` hanya menerima `Authorization: Bearer $JOB_SECRET` (401 tanpa secret, juga bila secret tidak di-set); service compose `scheduler` (busybox `crond`) memanggilnya lewat jaringan internal dan tercatat menembak `send` dan `import` pada 13.30 UTC; Caddy menjawab 404 untuk `/api/jobs/*` dari luar. Runner F13-03 baru (SMTP ke Mailpit) 2/2: tanpa secret ditolak, satu delivery terkirim dan tiba di Mailpit, replay mengirim 0. Integration F13-02 91 lulus + 2 skip; E2E Operator dan Admin 12/12 (termasuk retry delivery gagal); typecheck, 45 file/318 test, lint, build, `check:migrations`, secret scan, `npm ls`; `@upstash/qstash` dihapus. Jadwal daily 23.00 UTC belum teramati menembak sendiri (dipanggil manual dengan perintah yang sama). Rincian: DEVLOG Session 317.
  **Files:** `apps/web/src/server/qstash/handler.ts`, `apps/web/src/routes/api/qstash/{daily,send}.ts`, `apps/web/src/routes/api/jobs/import/process.ts`
  **Depends:** MIG-02
  **DoD:** Endpoint job menolak request tanpa shared secret yang benar; pemicu harian dan pengiriman berjalan dari cron; idempotency key, status delivery, dan retry F13-03 tetap lulus; replay tidak menggandakan notifikasi; tidak ada impor `@upstash/qstash`.

- [x] **MIG-05 — Ganti Resend dengan SMTP.** [Role: Policy & Reminder Agent]
  **Evidence 2026-11-24 (Completed):** lewat Gmail SMTP nyata, OTP daftar/reset/perangkat baru, reminder uji, dan email persetujuan akses tiba di Kotak Masuk Gmail; email uji ke alamat non-Gmail (`pknstan.ac.id`) juga tiba di Kotak Masuk (dikonfirmasi pemilik). Rincian: DEVLOG Session 323 dan 326.
  **Evidence 2026-11-17 (Needs Fix, belum dicentang):** reminder, OTP, reset, dan undangan terkirim lewat SMTP ke Mailpit lokal; template `emails/*` tidak berubah; kegagalan SMTP menjadi delivery `failed` yang dapat di-retry; body dan penerima tidak masuk log. Belum terpenuhi: uji keterkiriman ke kotak masuk Gmail dari domain pengirim (menunggu penyedia SMTP dan DNS dari pemilik).
  **Keputusan 2026-11-18:** penyedia = Gmail SMTP dengan App Password akun khusus (ADR-008 Amandemen SMTP). SPF, DKIM, dan DMARC dikelola Google, jadi langkah DNS pengirim tidak berlaku; "domain pengirim" pada DoD dibaca sebagai `gmail.com`. Uji kotak masuk memakai `scripts/smtp-smoke.mjs` dan alur OTP nyata.
  **Files:** `apps/web/src/server/jobs/handler.ts` (pengiriman), `apps/web/src/env.server.ts`
  **Depends:** MIG-02; dikerjakan bersama MIG-03; penyedia SMTP dan DNS pengirim (SPF, DKIM, DMARC) ditetapkan pemilik
  **DoD:** Reminder, digest, eskalasi, kode OTP, dan reset kata sandi terkirim lewat SMTP pada environment uji; pengembangan lokal memakai penangkap email lokal; keterkiriman ke kotak masuk Gmail (bukan spam) diuji dari domain pengirim sebelum task ditutup; template `apps/web/src/emails/*` tidak berubah; kegagalan SMTP tercatat sebagai delivery gagal yang dapat di-retry; body email dan daftar penerima penuh tidak masuk log.

- [x] **MIG-06 — Simpan berkas import pada storage lokal privat.** [Role: Import & Export Agent]
  **Amandemen DoD (keputusan pemilik 2026-11-18):** `uploadImportFn` tidak pernah menyimpan berkas; berkas di-parse di memori dan hanya hasilnya yang masuk `import_jobs` (`storage_key` selalu null). Karena berkas tidak pernah menyentuh disk, syarat "tidak dilayani publik", "dihapus saat job terminal", dan "sapuan yatim 7 hari" terpenuhi tanpa direktori storage, dan direktori tidak dibuat. Bila kelak berkas perlu disimpan (misalnya untuk commit penuh pada IMPORT-FIX-01), DoD asli berlaku kembali.
  **Evidence 2026-11-18:** `R2_*` dihapus dari `env.server.ts` dan `.env.example`; komentar batas Vercel/R2 diperbarui; unit test baru `server/import/parser.test.ts` mengunci penolakan format, signature ZIP pada `.csv`, > 10 MB, dan > 10.000 baris. Typecheck, 46 file/322 test, lint, build, `check:migrations`, secret scan; migrate + seed dari database kosong; integration F13-02 91 lulus + 2 skip (termasuk ServerFn upload/list/get/commit/cancel import). Rincian: DEVLOG Session 318.
  **Files:** `apps/web/src/server/import.ts`, adapter storage server baru, `apps/web/src/env.server.ts`
  **Depends:** MIG-02
  **DoD:** Berkas import disimpan dengan nama acak buatan server di direktori yang tidak dilayani publik; dihapus saat job terminal; sapuan berkas yatim maksimal 7 hari terjadwal; validasi extension, MIME, signature, 10 MB, dan 10.000 baris tetap; variabel `R2_*` dihapus.

- [x] **MIG-07 — Bersihkan dependency lama dan verifikasi ulang gate Fase 13.** [Role: QA Agent / Security Agent]
  **Evidence 2026-11-25:** paket dan variabel lama tidak ada lagi; dua workaround neon-http dihapus (`calculate.ts`, `manage-access.ts`). Gate lokal hijau pada PostgreSQL kosong: integration F13-02 102 + 2 skip, F13-03 2/2, E2E F13-04 dan F13-05 12/12 pada build produksi, F13-07, serta seluruh langkah `ci.yml` (audit exit 0). Quality Gate GitHub `45540194127` hijau pada `266d47e` (PR #1). Security review tanpa critical/high; residual medium CSRF server function dibawa ke F13-09/F13-10. Rincian: DEVLOG Session 327.
  **Files:** `package.json` workspace, `.github/workflows/ci.yml`, `.env.example`, `docs/uat-report.md`
  **Depends:** MIG-01–MIG-06
  **DoD:** Paket dan variabel environment Clerk, Neon, QStash, Resend, dan R2 terhapus; integration tenant isolation (F13-02), policy/reminder (F13-03), E2E Operator dan Admin (F13-04, F13-05), performance baseline (F13-07), dan CI quality gate (F13-08) hijau pada stack baru; security review ulang untuk autentikasi, sesi, reset kata sandi, undangan, dan endpoint job tanpa temuan critical/high (F13-06).

- [ ] **SMTP-DOMAIN-01 — Pindahkan pengirim email ke `notifikasi@ikpa.web.id` lewat Brevo free.** [Role: Policy & Reminder Agent] — **Dibatalkan pemilik 2026-11-18:** Brevo free menampilkan logo Brevo di footer email; Gmail SMTP dipakai permanen. Task tidak dikerjakan dan checkbox tetap kosong.
  **Dasar:** keputusan pemilik 2026-11-18 — Gmail SMTP dipakai dulu (ADR-008 Amandemen SMTP); setelah domain tersedia, pengirim memakai alamat no-reply berdomain sendiri (tanpa mailbox dan tanpa forwarding) lewat Brevo free (300 email/hari, DKIM domain sendiri). Tidak ada perubahan kode; hanya variabel `SMTP_*`.
  **Files:** `.env.smtp.local` / environment server (tidak di-commit), `docs/adr/ADR-008-data-residency-self-hosted-stack.md`, `docs/revisi-v2/TSD-Simulator-IKPA.md`
  **Depends:** domain `ikpa.web.id` terdaftar (sejalan dengan F13-09); akun Brevo, verifikasi domain (Brevo code, DKIM, DMARC `p=none`), dan SMTP key dibuat pemilik; MIG-05
  **DoD:** `scripts/smtp-smoke.mjs` exit 0 ke Gmail dan ke alamat kemenkeu dan email tiba di Kotak Masuk (bukan Spam); header asli Gmail menunjukkan DKIM dan DMARC pass untuk `ikpa.web.id`; OTP daftar dan reset terkirim lewat Brevo dan dapat dipakai masuk; gate standar tidak berubah; DMARC dinaikkan ke `p=quarantine` setelah laporan bersih ±1–2 minggu.

### Sub-fase SEC-AUDIT — Pemeliharaan Dependency Audit

> **Dasar:** gate `npm audit --omit=dev --audit-level=high` pada F13-06/F13-08. Task ini tidak mengubah perilaku produk; tidak ada kenaikan major tanpa persetujuan pemilik. Ditambahkan ke task list pada 2026-11-18 karena sebelumnya hanya tercatat di BACKLOG.

- [x] **SEC-AUDIT-01 — Hijaukan audit produksi tanpa mengubah perilaku produk.** [Role: DevOps/Security Agent]
  **Files:** `apps/web/package.json`, `package-lock.json`
  **DoD:** Audit produksi exit 0 tanpa kenaikan major; typecheck, test, lint, build, integration, dan E2E tidak berubah. Selesai 2026-11-17 (`434710c`, DEVLOG Session 314).

- [x] **SEC-AUDIT-02 — Naikkan `drizzle-kit` agar peer `better-auth` valid.** [Role: DevOps/Security Agent]
  **Files:** `packages/db/package.json`, `package-lock.json`
  **DoD:** `npm ls` exit 0; migration dari database kosong menghasilkan skema identik; dependency lain tidak berubah. Selesai 2026-11-18 (`05c14c6`, DEVLOG Session 315). Belum diverifikasi: `drizzle-kit generate` (butuh TTY).

- [x] **SEC-AUDIT-03 — Kembalikan audit produksi ke exit 0 setelah advisory `picomatch`.** [Role: DevOps/Security Agent]
  **Files:** `package-lock.json` (perkiraan) · **Depends:** versi patch `picomatch` untuk GHSA-fc5q-39xc-vjpf, atau keputusan penerimaan risiko oleh pemilik
  **DoD:** `npm audit --omit=dev --audit-level=high` exit 0 tanpa menurunkan `vite` atau kenaikan major; gate standar, integration, dan E2E tidak berubah. Selesai 2026-11-23 tanpa perubahan lockfile: advisory ditarik GitHub (DEVLOG Session 322).

### Sub-fase UIFIX — Perbaikan Tampilan dan Perilaku Fitur

- [ ] **INVITE-BULK-01 — Undangan massal Operator Satker dari Excel.** [Role: Auth & Access Agent]
  **Dasar:** keputusan pemilik 2026-11-23 — satker KPPN Malang (±150) masuk lewat undangan Admin agar Admin tidak memverifikasi permintaan satu per satu saat peluncuran.
  **Files:** `apps/web/src/server/admin-access.ts`, `apps/web/src/routes/admin-kppn/access.tsx` · **Depends:** MIG-03; format daftar satker dan PIC (kode, nama satker, email) dari pemilik
  **DoD:** Admin mengunggah satu berkas, melihat pratinjau per baris (valid, duplikat, satker sudah punya Operator) sebelum mengirim; setiap baris valid menjalankan jalur undangan yang sama dengan `assignUserAccessFn`; laporan hasil per baris; tenant isolation F13-02 tetap lulus.

- [x] **DEMO-01 — Mode demo untuk umum.** [Role: Product & IKPA Analyst]
  **Dasar:** keinginan pemilik 2026-11-23 agar aplikasi dapat dicoba umum tanpa mengklaim satker sungguhan.
  **Depends:** keputusan produk pemilik (bentuk demo, data contoh, batas waktu/akun) · **DoD:** ditetapkan setelah keputusan; data demo terpisah dari data satker asli dan tidak dapat mengubahnya.
  **Keputusan pemilik 2026-12-07:** sandbox per pengunjung, hanya peran Operator (tidak ada demo Admin). Tombol "Coba Demo" di halaman depan membuat satker contoh milik pengunjung berisi data seed, tanpa email atau kata sandi; satker demo berada di lingkup KPPN demo terpisah sehingga isolasi F13-02 mencegahnya menyentuh data asli dan Admin KPPN Malang tidak melihatnya; data dihapus otomatis setelah 24 jam oleh scheduler yang ada; batas jumlah sandbox per IP dan batas total sandbox aktif; pengingat dan email tidak pernah dikirim untuk akun demo. Dikerjakan setelah F13-10 (CSRF + rate limit) dan sebelum UAT F13-13. **Depends:** F13-10; amandemen FSD v2 karena perubahan perilaku produk.
  **DoD:** semua butir keputusan di atas terpenuhi dan diuji; regression isolasi F13-02 membuktikan sandbox tidak dapat membaca/mengubah data satker asli dan tidak terlihat oleh Admin; penghapusan 24 jam teruji; batas per IP dan total teruji; tidak ada email/pengingat untuk akun demo.
  **Evidence 2026-12-07 (Completed, lokal):** amandemen FSD v2 butir 9; rancangan `docs/superpowers/specs/2026-12-07-demo-sandbox-design.md`; `demo-sandbox-http.integration.test.ts` 6/6 dan integration total 108 + 2 skip; `mailer.server.test.ts`. Batas: 3 sandbox/IP/24 jam, 100 aktif. Rincian: DEVLOG Session 332.

- [ ] **UIFIX-00 — Inventarisasi dan klasifikasi perbaikan.** [Role: Product & IKPA Analyst]
  **File:** `docs/BACKLOG.md`
  **Depends:** daftar perbaikan dari pemilik
  **Kandidat tercatat:** IMPORT-FIX-01 di bawah.
  **DoD:** Setiap butir memiliki ID `UIFIX-nn`, halaman/komponen terdampak, dan klasifikasi: *tampilan saja* (freeze-exception seperti `UI-DISPLAY-ONLY-*`, boleh paralel dengan MIG) atau *perilaku* (wajib amandemen FSD/acceptance criteria v2 dan regression test, dikerjakan setelah MIG-06). Butir pada layar masuk, daftar, atau Manajemen Akses digabung ke MIG-03.

- [ ] **IMPORT-FIX-01 — Commit import memakai seluruh baris valid, bukan 100 pertama.** [Role: Import & Export Agent]
  **Temuan 2026-11-18 (MIG-06):** `uploadImportFn` menyimpan hanya `validRows.slice(0, 100)` di `error_report_json`, dan `commitImportFn` meng-commit dari situ, sehingga berkas dengan lebih dari 100 baris valid terpotong diam-diam dan job tetap `completed`. Menu Import sedang dinonaktifkan, jadi belum berdampak pada pengguna.
  **Files:** `apps/web/src/server/import.ts` (dan storage berkas bila dipilih) · **Depends:** keputusan pemilik mengaktifkan kembali menu Import; klasifikasi perilaku pada UIFIX-00
  **DoD:** Seluruh baris valid (hingga 10.000) ter-commit atau user diberi tahu dengan jelas; regression test untuk berkas > 100 baris; tenant isolation F13-02 tetap lulus.

- [x] **F13-09 â€” Konfigurasi deployment VPS Indonesia (semula deployment Vercel; diubah ADR-008).** [Role: DevOps Agent]
  **Files:** `docs/deployment-vps.md` (baru), `docker-compose.yml`, konfigurasi reverse proxy; `docs/deployment-vercel.md` historis · **Depends:** MIG-07  
  **DoD:** Environment staging dan production terpisah pada VPS di Indonesia; database dibuat dengan encoding UTF8 (temuan MIG-01: WIN1252 menolak karakter pada `breakdown_json`); domain dan TLS aktif; migration dan seed dijalankan lewat prosedur tertulis; cron job harian terpasang; backup `pg_dump` terjadwal dengan uji restore dan lokasi backup di Indonesia; rollback terdokumentasi; secret hanya ada di environment server.
  **Amandemen DoD (keputusan pemilik 2026-12-06):** satu lingkungan di VPS — `https://simulator.ikpa.web.id` adalah production; staging adalah `docker compose` lokal pemilik dengan stack yang sama (MIG-02). Pengganti pemisahan lingkungan: Quality Gate CI, uji lokal, dan backup sebelum setiap update (`docs/deployment-vps.md` §5). UAT F13-13 dijalankan di VPS sebelum satker diundang, lalu akun dan data uji dibersihkan. Lingkungan staging kedua di VPS dapat ditambahkan kemudian bila update sering bermasalah.
  **Evidence 2026-12-06 (Completed):** production aktif di `https://simulator.ikpa.web.id` (Tencent Cloud Indonesia) dengan TLS, DB UTF8, migrate + seed acuan, cron compose, backup harian (crontab 1 baris) + uji restore, salinan di laptop pemilik, rollback dan secret sesuai `docs/deployment-vps.md`. Rincian: DEVLOG Session 329.

- [x] **F13-10 â€” Konfigurasi security baseline VPS dan reverse proxy (semula Cloudflare; diubah ADR-008).** [Role: DevOps Agent]
  **File:** `docs/security-baseline-vps.md` (baru); `docs/cloudflare-security-baseline.md` historis · **Depends:** F13-09  
  **DoD:** TLS dan HSTS aktif; firewall host hanya membuka port yang diperlukan; SSH hanya dengan kunci; rate limit di reverse proxy untuk login, daftar, reset kata sandi, upload, export, dan endpoint job (menutup residual medium F13-06); endpoint job tidak dapat dipanggil dari internet publik tanpa secret; response data sensitif tidak di-cache; keputusan mitigasi DDoS tercatat; seluruh aturan terdokumentasi dan diterapkan pada staging.
  **Amandemen DoD (keputusan pemilik 2026-12-07):** rate limit dipasang di aplikasi (Better Auth untuk login/daftar/reset/OTP; middleware global untuk server function; batas per satker untuk upload dan export), bukan di reverse proxy, karena image Caddy resmi tidak memiliki rate limit. Endpoint job tetap ditutup di Caddy (404). Mitigasi DDoS: UFW + rate limit aplikasi, tanpa layanan anti-DDoS terkelola (penyedia tidak dapat memastikan Anti-DDoS Basic Tencent). Diterapkan pada production VPS dan compose lokal (amandemen F13-09). Rincian: `docs/security-baseline-vps.md`.
  **Evidence 2026-12-07 (Completed):** di VPS `strict-transport-security: max-age=31536000`, `/operator` `cache-control: no-store`, POST `/_serverFn` dari origin asing 403, `/api/jobs/*` 404; Operator menyimpan data dan Admin membuka halaman tanpa error. Rincian: DEVLOG Session 331.

- [x] **F13-11 â€” Tambahkan observability dan alert.** [Role: DevOps Agent]
  **Scope:** Structured logs, request ID, redaction, calculation latency, job/delivery/import failures, publish errors  
  **DoD:** Alert harian/job gagal, delivery threshold, stuck import, dan publish failure dapat diuji. Sesuai ADR-008, log ditulis terstruktur ke stdout dengan rotasi di host VPS dan alert dikirim lewat SMTP; layanan observability di luar Indonesia tidak dipakai.
  **Evidence 2026-11-25 (Needs Fix, belum dicentang):** request middleware global menulis log JSON per request dengan request ID yang sama di header respons dan `audit_logs.request_id`; alert `ALERT_EMAIL` untuk keempat kondisi DoD; rotasi `json-file` 5 × 10 MB. Drill lokal: delivery gagal dan import macet masing-masing mengirim alert ke Mailpit; secret salah tidak. Belum: verifikasi di VPS (F13-09) dan penerima `ALERT_EMAIL` dari pemilik. Rincian: DEVLOG Session 328.
  **Evidence 2026-12-06 (Completed):** di VPS log JSON + request ID dan rotasi 5 × 10m aktif; drill DB mati mengirim alert job gagal ke `ALERT_EMAIL` pemilik. Rincian: DEVLOG Session 329.

- [x] **F13-12 â€” Buat runbook operasional.** [Role: Technical Writer]
  **Files:** `docs/runbook-operations.md`, `docs/runbook-incidents.md`  
  **DoD:** Seed/admin recovery, failed migration/job/email/import, rule rollback, secret rotation, dan escalation owner tersedia. Selesai 2026-09-09; runbook sengaja menyatakan preview/staging sebagai prasyarat dan tidak mengasumsikan credential vendor.

- [x] **F13-13 â€” Laksanakan UAT berbasis acceptance criteria.** [Role: Product & IKPA Analyst]
  **File:** `docs/uat-report.md` · **Depends tambahan (ADR-008):** MIG-07, F13-09, dan seluruh UIFIX yang disetujui; UAT dijalankan di VPS (`simulator.ikpa.web.id`) sebelum satker diundang, lalu akun dan data uji dibersihkan (amandemen F13-09 2026-12-06)  
  **Depends:** F13-00â€“F13-12
  **DoD:** Seluruh `V2-AC-01..24` pada `docs/revisi-v2/ACCEPTANCE-CRITERIA.md` memiliki bukti pass/fail, environment, owner defect, severity, dan keputusan rilis; acceptance criteria v1 yang historis tidak digunakan sebagai kontrak aktif.

- [x] **F13-14 â€” Verifikasi go-live regulasi dan data.** [Role: Product & IKPA Analyst]
  **Files:** `docs/go-live-checklist.md`, `docs/regulatory-verification-2026.md`  
  **Depends:** F0-02, F13-13  
  **DoD:** Tidak ada parameter mandatory/score produksi berstatus belum diverifikasi; source dan approver tercatat.

  **Evidence 2026-12-09:** `docs/go-live-checklist.md` `GO` (13/13 + 4 gate). Tidak ada parameter `needs_verification`: 45 `verified`, 21 `accepted_by_owner` (disetujui pemilik produk tanpa surat resmi, `docs/lembar-keputusan-parameter-2026.md`). Rincian: DEVLOG Session 337.

## 19. Urutan Milestone yang Disarankan

| Milestone | Cakupan | Exit criteria |
|---|---|---|
| M0 â€” Decision Ready | Fase 0 | ADR, kontrak, dan status regulasi cukup untuk membangun tanpa asumsi tersembunyi |
| M1 â€” UI Prototype | Fase 1â€“4 | Seluruh area publik, Operator, dan Admin dapat didemokan dengan dummy data |
| M2 â€” UI Accepted | Fase 5 | Stakeholder menerima navigasi, responsivitas, state, dan alur utama |
| M3 â€” Domain Ready | Fase 6 | Engine deterministik dan golden tests lulus |
| M4 â€” Backend Ready | Fase 7â€“10 | DB, auth, domain services, policy, scheduler, dan email tersedia |
| M5 â€” Integrated MVP | Fase 11â€“12 | Mock diganti backend per domain; import/export lengkap |
| M6 â€” Release Candidate | Fase 13 | Security, performance, E2E, UAT, dan verifikasi regulasi lulus |

## 20. Referensi Dokumentasi Terkini melalui Context7

Task teknis harus memeriksa dokumentasi terkini lagi saat mulai dikerjakan karena package saat ini memakai beberapa dependency `latest`.

- [TanStack Start â€” routing](https://tanstack.com/start/latest/docs/framework/react/guide/routing): file-based routes berada di `src/routes` dan route tree dihasilkan oleh tooling.
- [TanStack Start â€” middleware](https://tanstack.com/start/latest/docs/framework/react/guide/middleware): global request middleware dikonfigurasi melalui `createStart` di `src/start.ts`.
- [TanStack Start â€” server functions](https://tanstack.com/start/latest/docs/framework/react/guide/server-functions): loader dan komponen dapat memanggil server functions; otorisasi tetap server-authoritative.
- [Better Auth — TanStack Start](https://www.better-auth.com/docs/integrations/tanstack): handler dipasang pada server route catch-all `src/routes/api/auth/$.ts` (GET/POST ke `auth.handler`); sesi dibaca server-side. Menggantikan rujukan Clerk sejak MIG-03 (ADR-008).
- [Drizzle ORM PostgreSQL schema](https://orm.drizzle.team/docs/schemas): schema, enum, table, FK, index, dan inferred types didefinisikan secara type-safe.
- [Drizzle Kit migrate](https://orm.drizzle.team/docs/drizzle-kit-migrate): migration SQL yang belum diterapkan dijalankan dan dicatat pada migration log; migration generated harus direview dan diuji pada database kosong.

## 21. Definition of Done Global

Sebuah fitur baru dianggap selesai hanya bila:

- requirement dan acceptance criteria terkait dapat ditelusuri;
- UI memiliki loading, empty, incomplete, error, success, dan policy-locked state bila relevan;
- desktop dan mobile dapat digunakan dengan keyboard serta tidak mengandalkan warna saja;
- server memverifikasi auth, scope, Zod schema, dan audit untuk setiap mutasi;
- nominal dan skor tidak memakai floating point yang tidak terkontrol;
- rule set version serta disclaimer terlihat pada hasil/snapshot/laporan;
- unit/integration/E2E yang proporsional lulus;
- tidak ada secret atau data sensitif pada client bundle dan log;
- task tidak menyentuh file di luar scope yang disetujui tanpa dipecah atau dinaikkan menjadi task besar.
- `BACKLOG.md` dan `DEVLOG.md` telah diperbarui, serta checkbox task telah ditandai sesuai status sebenarnya.
