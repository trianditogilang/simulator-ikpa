# Go-live Checklist — Simulator IKPA

**Current decision:** `GO` — 2026-12-09, keputusan pemilik produk. 13 dari 13 butir
dan keempat gate tambahan selesai; dua butir terakhir (Gmail SMTP dan 21 parameter)
diterima pemilik sebagai risiko yang disadari, tanpa surat resmi instansi. Residual
diterima: Gmail di luar Indonesia, 21 parameter `accepted_by_owner`, sisa data uji
UAT, OTP dapat masuk Spam.

- [x] Contract v2 and 24 V2-AC indexed.
- [x] Typecheck, workspace unit/golden tests, lint, build, and local E2E smoke
      pass.
- [x] Production mock/fallback/export signature guards are fail-closed.
- [x] Isolated preview database migrated and seeded with non-production data.
      Amandemen DoD 2026-12-06: staging = `docker compose` lokal. Setiap
      verifikasi membuat DB uji `simulator_ikpa_demo_test`, migrate + seed, lalu
      menghapusnya (terakhir DEVLOG Session 335); CI migrate + seed DB kosong.
- [x] No service outside Indonesia stores or processes application data
      (ADR-008 inventory verified after MIG-01..MIG-07).
      Aplikasi, database, dan backup ada di VPS Tencent Indonesia (salinan backup
      di laptop pemilik); browser tanpa host pihak ketiga (MIG-02). **Terbuka:**
      pengecualian Gmail SMTP (ADR-008, Amandemen SMTP) memproses isi email dan
      alamat penerima di luar Indonesia — menunggu konfirmasi aturan instansi.
      2026-12-09: opsi SMTP Indonesia dibandingkan (tidak ada yang gratis;
      KIRIM.EMAIL ±Rp300.000/tahun) → **pemilik tetap memakai Gmail**. Pemilik
      menyatakan instansi setuju tanpa surat resmi (2026-12-09) → pengecualian
      Gmail diterima; satu-satunya data aplikasi di luar Indonesia.
- [x] Authenticated Operator and Admin E2E pass on desktop and mobile on the
      ADR-008 stack (Better Auth + self-hosted PostgreSQL).
      `run-f13-04-e2e.mjs` dan `run-f13-05-e2e.mjs` 12/12 Chromium + Mobile
      Chrome (Session 328; diulang Session 331). Ulangi pada commit rilis (gate
      tambahan 1).
- [x] Cross-tenant/cross-KPPN integration suite pass.
      Lokal 115 + 2 skip (Session 335, 2026-12-08); langkah CI "Authenticated
      integration isolation" lulus pada `96ff2df` (run `48195992221`).
- [x] Mandatory reminder policy and idempotent delivery replay pass.
      Runner F13-03 2/2 di stack ADR-008: tanpa secret ditolak, satu delivery
      tiba di Mailpit, replay mengirim 0 (Session 328); policy aktif dipakai
      Reminder Center (UAT-15, AC-19 Pass).
- [x] CI quality gate runs on a remote pull request without skipped steps.
      **Gagal sejak 2026-12-06** (`b50254d`; terakhir hijau `5f55e8c`,
      2026-11-29). Langkah "Dependency audit" (`--omit=dev --audit-level=high`)
      menemukan 3 high: `ws` 8.21.3 (fix non-breaking), `unzipper` 0.10.14 dan
      `exceljs` 4.4.0 (fix npm = downgrade breaking). Akibatnya Production build
      dan E2E smoke di CI dilewati. Diperbaiki lokal 2026-12-09 (`ws` 8.23.1,
      `unzipper` 0.12.5 lewat `overrides`; audit high exit 0); Quality Gate `48203560524` pada
      `2bd9677` hijau di semua langkah, termasuk Production build dan E2E smoke.
- [x] VPS staging deployment, reverse-proxy/firewall rules, and backup restore
      are verified (F13-09, F13-10).
      Production `https://simulator.ikpa.web.id` (Session 329): TLS, UFW
      22/80/443, backup harian dengan `pg_restore` ke `restore_test` cocok;
      CSRF, rate limit, HSTS terbukti `curl` (Session 331).
- [x] Observability, alert, rollback, and secret-rotation drills pass.
      Alert lulus di VPS (DB dimatikan → email `ALERT_EMAIL`, F13-11).
      Latihan VPS 2026-12-09 (DEVLOG Session 337): rollback `23fd00b` →
      `0cf694f` 3,7 dtk dan maju kembali ke `10ba43d` 4,5 dtk sampai 200 (ikon
      keluar membuktikan versi); rotasi `JOB_SECRET`, `POSTGRES_PASSWORD`,
      `BETTER_AUTH_SECRET` sesuai `docs/deployment-vps.md` §5a. Tidak dilatih:
      `SMTP_PASSWORD` (Gmail menunggu konfirmasi instansi) dan pemulihan
      `--clean` ke DB utama (restore terbukti ke `restore_test`).
- [x] UAT report has no unresolved Blocked/Needs Fix criteria.
      `docs/uat-report.md` `Completed / GO` 2026-12-08; residual diterima
      pemilik (OTP dapat masuk Spam, event Dispensasi/Revisi DIPA di luar
      cakupan).
- [x] 2026 regulatory parameters have source and approver recorded.
      21 parameter tanpa naskah resmi (REG-004, REV-005, DEV-004, ABS-006,
      KON-006, TAG-003, UPT-006, OUT-004, REM-001..012, REM-014) disetujui pemilik
      produk 2026-12-09 tanpa surat resmi → `accepted_by_owner`; reminder register
      yang belum ada di aplikasi tidak dipakai. Tidak ada lagi `needs_verification`.
      Lembar keputusan untuk approver: `docs/lembar-keputusan-parameter-2026.md`.
      REM-013 (kalender) `verified` 2026-12-09: SKB 2026/2027 diisi di production.

## Gate tambahan sebelum `GO`

1. Ulang E2E Operator/Admin, integration, dan smoke pada commit rilis (UI
   berubah selama UAT putaran 2). 2026-12-09 (DEVLOG Session 337), diulang
   setelah perbaikan detail satker di luar KPPN (500 → "tidak ditemukan"):
   typecheck, unit, lint, build lulus; integration 115 + 2 skip; E2E Operator
   12/12, Admin 12/12, smoke 2/2 terhadap build produksi di DB uji terpisah, log
   app 0 error. **Selesai** untuk kode app commit perbaikan itu; ulang bila kode
   app berubah lagi sebelum rilis.
2. `VALIDATE CONSTRAINT` enam `*_non_negative` (migration 0010): VPS terbukti
   tanpa nilai negatif 2026-12-09; migration `0012_validate_non_negative_amounts`
   di-deploy VPS `23fd00b`, keenam constraint `convalidated = t`. **Selesai.**
3. Ukur ulang performa di VPS (F13-07 diukur di Neon; DEVLOG Session 290 meminta
   production-load/`EXPLAIN ANALYZE` sebelum GO). VPS `bd75efb` 2026-12-09 (DEVLOG
   Session 337): runner F13-07 di DB terpisah — kalkulasi median 22,6 ms, query
   `EXPLAIN ANALYZE` < 0,4 ms dengan index; 170 permintaan serentak × 6 ke `/` dan
   `/sign-in` 1.020/1.020 `200`, p50 285 ms, p95 603 ms, app 124,5 MiB.
   **Selesai.** Batas: seed 1 satker; halaman yang perlu login tidak dibebani.
4. Admin melengkapi libur/cuti bersama 2026–2027 sesuai SKB (**selesai** 2026-12-09,
   VPS `330a157`, cuti bersama dihitung libur — keputusan pemilik), dan data uji UAT
   dibersihkan sebelum satker diundang (keputusan pemilik Session 329; draft
   rule set `2026.2-uji` tidak dapat dihapus dan tidak dipakai skor).
   Inventaris baca-saja VPS 2026-12-09: sisa uji hanya 2 akun tanpa akses (uji
   AC-03), 1 permintaan akses `rejected`, dan draft `2026.2-uji`; tanpa import job
   uji. **Keputusan pemilik: semua dibiarkan sebagai residual yang diterima.**
   **Selesai.**

Do not change this decision to `GO` from a local smoke run alone.
