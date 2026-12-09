# UAT Report — Revisi v2

**Status:** `Completed / GO` (F13-13, 2026-12-07 s.d. 2026-12-08)
**Environment:** production VPS `https://simulator.ikpa.web.id` (putaran 1 `fb815a9`; putaran 2 `5e6b1d2`, hotfix `9f38d50`, `0774864`, `3d267c6`, `719c687`, `9c1419d`, `3e81cc2`, `d271c74`), browser bawaan Claude desktop. Operator diuji memakai sandbox "Coba Demo" (`DEMO-A8F9F4F5`, `DEMO-647245C2`; terhapus otomatis 24 jam) dan sesi Operator 411782 milik pemilik (baca saja); Admin memakai akun Admin KPPN Malang yang masuk sendiri oleh pemilik. Tidak ada data satker asli yang diubah.
**Contract:** [Acceptance Criteria Revisi v2](revisi-v2/ACCEPTANCE-CRITERIA.md)
**Bukti pendukung non-VPS:** integration `run-f13-02-integration.mjs` 109 lulus + 2 skip pada DB uji lokal terisolasi (2026-12-07, termasuk perbaikan UAT-01..03, 05, 06, 07); web unit 25 file/149 test; build; unit/golden test workspace.

Bukti stack lama (Vercel/Neon/Clerk, 2026-09) tidak lagi dipakai sebagai bukti UAT (ADR-008).

## Hasil per kriteria

| ID | Status | Bukti VPS 2026-12-07 / blocker |
|---|---|---|
| V2-AC-01 | Pass | Landing dengan Coba Demo dan satu form Masuk |
| V2-AC-02 | Pass | Admin mendarat di `/admin-kppn/dashboard`, `/operator/*` dialihkan; sesi Operator demo mendarat di `/operator/dashboard` |
| V2-AC-03 | Pass (`3e81cc2`) | Pemilik mendaftar sendiri dengan email tanpa mapping (OTP diterima, masuk folder Spam, lihat UAT-17) → `/access-pending` "Menunggu Persetujuan Admin KPPN"; `/operator/dashboard`, `/operator/reminders`, `/admin-kppn/dashboard`, `/admin-kppn/policy/workdays` semuanya dialihkan ke `/access-pending` tanpa data satker. Batas server function tetap lewat integration |
| V2-AC-04 | Pass | Dashboard 8 indikator; 8 workspace + Riwayat/Panduan/Pengaturan HTTP 200 |
| V2-AC-05 | Pass (integration) | Sandbox tidak dapat membaca/menulis satker asli (`demo-sandbox-http`), isolasi F13-02 109 lulus; satker demo tidak tampil di Admin VPS |
| V2-AC-06 | Pass | Detail satker 411782 read-only (0 input/tombol), hanya satker KPPN Malang |
| V2-AC-07 | Pass (integration + VPS UI) | VPS: 2 Admin aktif, hapus akun sendiri nonaktif, pesan minimal 1 Admin aktif. Siklus cabut di VPS tidak dijalankan (keputusan pemilik 2026-12-08: cabut = hapus akun permanen, tanpa pulihkan). Integration DB uji: Admin kedua di scope sama mendapat slot dan peran setara lalu dihapus Admin sesi lewat `hardDeleteUserFn`; hapus diri ditolak; Admin aktif terakhir suatu scope ditolak oleh `hardDeleteUser`, `revokeAccess`, dan `toggleAccessActive` (`LastAdminRevocationError`) dan tetap aktif |
| V2-AC-08 | Pass (`3d267c6`) | Pagu negatif ditolak dengan pesan di dalam dialog (UAT-04); input angka membuang tanda minus; validasi server + CHECK database ≥ 0 untuk pagu, RPD, realisasi, KKP, RVRO (UAT-16). Import 404 sesuai keputusan |
| V2-AC-09 | Pass | 8 baris (7 berbobot + pengurang Dispensasi) dengan bobot dan Rule Set 2026.1 |
| V2-AC-10 | Pass (unit) | Golden/boundary test workspace lulus; tidak bergantung VPS |
| V2-AC-11 | Pass | What-if Revisi DIPA menampilkan Skor Simulasi; Aktual tetap 0 objek / 100,00 |
| V2-AC-12 | Pass | Skenario tersimpan ke Slot A, B, C ("data aktual database tidak berubah") |
| V2-AC-13 | Pass | Nama Slot A/B/C sama di dialog dan Riwayat |
| V2-AC-14 | Pass | 8 indikator, 5 prioritas, gap, Data Belum Lengkap/Lengkap; catatan UAT-09, UAT-10 |
| V2-AC-15 | Pass | Juli: Dashboard 94,98 = Riwayat 94,98 |
| V2-AC-16 | Pass | Compare Juli + Agustus + Skenario B per indikator (2–3 item) |
| V2-AC-17 | Pass (`9c1419d`) | UAT-06: buat versi baru (salin versi aktif), editor form per indikator dengan validasi bahasa Indonesia dan ringkasan perubahan, simpan draft, publish, retire. VPS sampai draft (keputusan pemilik: publish tidak diuji di produksi): 2026.1 tampil read-only; draft `2026.2-uji` dibuat dengan konfigurasi tersalin (0 perubahan); Capaian Output 25→23 memunculkan "Bobot indikator berjumlah 98, harus 100." di tab Bobot dan Publish nonaktif; Revisi DIPA 10→12 → total 100, "Draft tersimpan.", setelah reload ringkasan 2 perubahan tetap; tab Penyerapan (matriks) dan Dispensasi (bucket) tampil; console tanpa error; 2026.1 tetap aktif. Publish/retire lewat integration |
| V2-AC-18 | Pass (`9f38d50`) | Reminder Center 411782 tampil; dialog policy MANDATORY: "wajib aktif", centang Aktifkan terkunci, lead time 0–20 hari maks 4; penolakan server lewat integration |
| V2-AC-19 | Pass (`719c687`) | Tagihan H+17 dari data satker (`9f38d50`); Output 5 HK dan GUP/PTUP 30 hari kalender dari formula policy aktif (UAT-15). VPS: 411782 "Capaian Output Bulan November 2026", batas 07-12-2026 hari kerja, "Lewat Batas" (belum ada laporan RO); sandbox `DEMO-647245C2` juga "Batas Pengajuan GUP" dari SP2D 15-09-2026, batas 15-10-2026 hari kalender. PTUP hanya lewat unit test (sandbox tanpa TUP terbuka) |
| V2-AC-20 | Pass (integration, `9c1419d`) | Publish versi baru: versi lama retired, tahun anggaran tahun itu pindah, snapshot lama tetap `rule_set_id`/versi asal, delivery `scheduled` versi lama `skipped` (`RULE_SET_SUPERSEDED`). Tidak diuji publish di VPS (keputusan pemilik) |
| V2-AC-21 | Pass (integration) | Belum ada delivery di VPS (satker belum berisi transaksi) |
| V2-AC-22 | Pass (putaran 2) | UAT-05 diperbaiki: satker tanpa snapshot "—"/"Belum ada data", sumber Kosong; rata-rata hanya satker terdata |
| V2-AC-23 | Pass (integration + VPS UI) | VPS: halaman monitoring read-only, empty state benar; belum ada delivery di VPS sehingga failed delivery tidak dapat diamati tanpa menyisipkan data production (keputusan pemilik 2026-12-08). Integration: daftar delivery `failed` hanya dalam scope Admin, retry manual (diizinkan FSD) hanya untuk delivery sendiri dan delivery peer tidak berubah |
| V2-AC-24 | Pass | XLSX: MIME spreadsheetml, signature `PK`, unduhan blob tanpa URL permanen |

## Temuan

| ID | Severity | Temuan | Status |
|---|---|---|---|
| UAT-01 | High | Reminder Center Operator 500 bila satker belum punya delivery (`reminders.ts` melempar error alih-alih daftar kosong); mengenai setiap satker baru dan 411782 | Diperbaiki + regression integration; **terverifikasi VPS `9f38d50`**: Reminder Center 411782 tampil, log delivery 0 |
| UAT-02 | High | Event reminder Operator memakai tanggal default `2026-09-08`, bukan hari ini WIB | Diperbaiki (`todayWibIso`), di-deploy `5e6b1d2`; memicu UAT-15 |
| UAT-03 | Medium | Tenggat yang sudah lewat (Kontrak Dini TW I 31 Mar) tampil "Hari Ini!" di Dashboard | Diperbaiki, di-deploy `5e6b1d2`; Dashboard 411782 tanpa "Hari Ini!" palsu |
| UAT-04 | Medium | Pagu negatif diterima (regex `decimal18_2` mengizinkan `-`), menyimpang dari TSD (`budgets.amount`, `dipa_revisions.pagu_*` CHECK >= 0) | Diperbaiki lokal (keputusan pemilik 2026-12-07): server menolak pagu < 0 di pagu awal, edit akun, dan revisi; form menampilkan "Pagu tidak boleh negatif."; regression integration. **Terverifikasi VPS `0774864`**: −5000 ditolak dengan pesan di dalam dialog, pagu 57 tetap Rp0 |
| UAT-05 | High | Admin dashboard/daftar satker memakai nilai default 95,00 untuk satker tanpa snapshot; faktor risiko dan distribusi risiko memakai teks/angka tetap | Diperbaiki lokal: skor `null` → "—"/"Belum ada data", rata-rata hanya satker terdata, faktor risiko = indikator berbobot terendah, distribusi = indikator < 75; unit test. **Terverifikasi VPS `5e6b1d2`**: 411782 "—"/"Belum ada data", rata-rata "—", distribusi 0/0/0 |
| UAT-06 | High | Tidak ada UI pengelolaan rule set; halaman Rule Set mensyaratkan versi draft dan menggabungkan field mock | Sebagian: halaman Rule Set kini menampilkan rule set database tanpa mock dan tanpa syarat draft (lokal). UI draft/publish/retire menunggu keputusan pemilik; editor `$ruleSetId` tetap fail-closed di production. **VPS `5e6b1d2`**: halaman tampil 2026.1 Published. **2026-12-08 (desain `docs/superpowers/specs/2026-12-08-rule-set-editor-design.md`, disetujui pemilik):** editor nyata menggantikan mock; publish langsung berlaku (retire versi lama, pindahkan tahun anggaran, snapshot tetap); Operator tidak dapat memilih rule set draft/retired/tahun lain. **Terverifikasi VPS `9c1419d`** sampai simpan draft (draft uji `2026.2-uji` dibiarkan berstatus draft, tidak dipakai skor) |
| UAT-07 | High | Riwayat Versi Policy menampilkan data mock di production (2026.2 draft, 2025.1, "520 snapshot") | Diperbaiki lokal: data dari `listAdminRuleSetsFn`, mock `policy-history` dihapus. **Terverifikasi VPS `5e6b1d2`**: hanya 2026.1 |
| UAT-08 | Medium | Kalender Hari Kerja Admin "belum tersedia" di production | Diperbaiki lokal 2026-12-08 (desain `docs/superpowers/specs/2026-12-08-workday-calendar-editor-design.md`, keputusan pemilik: editor + audit, tanpa kalender berversi): halaman nyata per tahun/bulan, tambah/ubah/hapus libur dan hari kerja khusus (Sabtu/Minggu) dengan audit, peringatan tahun tanpa libur, contoh dampak H+17 dan Output 5 HK; loader kalender skor/Output/reminder memuat semua tahun (tenggat Desember yang jatuh di Januari) dan tidak lagi dipatok 2026; mock dan daftar libur di kode dihapus. Integration lulus. **Terverifikasi VPS `3e81cc2`:** 2026 tampil 16 libur seed, 248 hari kerja efektif, contoh dampak BAST 15-12-2026 → 08-01-2027 dan Output Desember → 07-01-2027; 2027 menampilkan peringatan belum ada libur; libur uji 01-01-2027 disimpan (peringatan hilang) → tenggat 2026 bergeser ke 11-01-2027 dan 08-01-2027 (lintas tahun), lalu dihapus (2027 kosong lagi); console tanpa error. Data 2026 hasil seed (16 libur, tanpa cuti bersama) belum diubah: dilengkapi Admin sesuai SKB 3 Menteri, termasuk 2027 |
| UAT-09 | Low | "Diperbarui" Dashboard tampil jam UTC (11.01) sedangkan Riwayat WIB (18.01) | Terbuka |
| UAT-10 | Analisis | Workspace UP/TUP 74,94 vs kartu Dashboard Desember 53,13 | Perlu analisis |
| UAT-11 | Low | Skenario bulan berjalan memberi Capaian Output 0,00 (Dashboard "Belum ada data"); dialog simpan "— poin" | Perlu analisis |
| UAT-12 | Low | Reminder Center menulis "Pengiriman email belum aktif" padahal SMTP aktif | Terbuka |
| UAT-13 | Low | Nama file ekspor mengulang tahun (`…-2026-2026-12-07.xlsx`) | Terbuka |
| UAT-14 | Low | Detail Admin: Dispensasi SPM pengurang 0,00 berlabel "Kritis" | Terbuka |
| UAT-16 | Medium | TSD juga mewajibkan >= 0 untuk `rpd_lines.amount`, `realizations.amount`, `kkp_usages.amount`, `output_reports.rvro`, tetapi validasi RPD/realisasi/UP-TUP masih menerima `-` dan tidak ada CHECK constraint di database | Diperbaiki lokal: validasi server RPD/realisasi/KKP/RVRO ≥ 0; migration `0010_non_negative_amounts` menambah CHECK ≥ 0 (NOT VALID) untuk ke-6 kolom TSD termasuk pagu; input angka bersama menolak tanda minus; pesan error tampil di dalam dialog Deviasi/UP-TUP/Kontrak/Dispensasi; regression integration. **VPS `3d267c6`**: "-5000" diketik menjadi "5.000", halaman Deviasi/UP-TUP/Kontrak/Dispensasi/Output/Reminder 200; VPS `719c687`: 6 constraint `*_non_negative` terpasang |
| UAT-15 | High | Event reminder Capaian Output, UP/TUP GUP, Dispensasi SPM, Revisi DIPA di jalur database adalah data tetap prototipe (dipatok 2026-09-08, sisa hari tertulis di kode). Dengan tanggal hari ini, tenggat Agustus melempar `end before start invalid` → Reminder Center 500 untuk semua satker di VPS `5e6b1d2`. Integration tidak menangkap karena NODE_ENV=test jatuh ke mock | Hotfix `9f38d50` (keputusan pemilik), **terverifikasi VPS**: event tetap dihapus, assertion integration menolak id `-mock`. Diperbaiki (keputusan pemilik 2026-12-08): event Output dan GUP/PTUP dari data satker dengan formula policy aktif; integration memastikan `evt-output-`/`evt-gup-` dari jalur database. **Terverifikasi VPS `719c687`** (411782 dan `DEMO-647245C2`, console tanpa error). Dispensasi/Revisi DIPA di luar AC-19, tetap terbuka |
| UAT-17 | Medium | Email kode verifikasi (OTP) dari Gmail SMTP (ADR-008) masuk folder Spam penerima Gmail; Operator yang tidak memeriksa Spam tidak dapat menyelesaikan pendaftaran/login perangkat baru | Diperbaiki lokal 2026-12-08 (keputusan pemilik: tetap Gmail sesuai ADR-008): pengirim tampil "Simulator IKPA" untuk semua email; layar isian kode menampilkan petunjuk memeriksa Spam/Promosi dan menandai "Bukan spam". Kuota gratis pengirim domain sendiri lebih kecil (Brevo 300/hari, Mailjet 200/hari, Resend 100/hari vs Gmail ±500 penerima/hari) dan opsi Brevo sudah dibatalkan di ADR-008 (logo Brevo). Residual: email tetap dapat masuk Spam sampai reputasi pengirim membaik. **Terverifikasi VPS `d271c74` (2026-12-08):** layar kode (browser bawaan) menampilkan "Tidak ada di Kotak Masuk? Periksa folder Spam atau Promosi, lalu tandai “Bukan spam” …"; pemilik melaporkan pengirim tampil "Simulator IKPA" (`simulator.ikpa.notif@gmail.com`) dan email masih di folder Spam (residual yang diterima) |

## Release decision

`GO` (2026-12-08): 24 V2-AC Pass; UAT-17 terverifikasi VPS `d271c74`. Residual yang tidak
menahan GO: OTP Gmail masih dapat masuk Spam (UAT-17); `VALIDATE CONSTRAINT` enam
`*_non_negative` (migration 0010; selesai 2026-12-09 lewat migration 0012, VPS `23fd00b`); event Dispensasi SPM/Revisi DIPA
(UAT-15, di luar AC-19); libur/cuti bersama 2026–2027 dilengkapi Admin (UAT-08); konflik
`hardDeleteUser` tanpa audit vs FSD butir 24 diputuskan pemilik (audit sebelum hapus, migration 0011, VPS `c0415b3`). Go-live regulasi
dan data tetap di F13-14.
