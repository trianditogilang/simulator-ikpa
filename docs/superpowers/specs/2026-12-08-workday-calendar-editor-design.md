# Desain — Kalender Hari Kerja Admin KPPN (UAT-08, ADM-09)

Tanggal: 2026-12-08 · Task: F13-13 (temuan UAT-08) · Status: disetujui pemilik 2026-12-08

## Maksud

Tabel `workdays` menentukan tenggat berbasis hari kerja: tagihan H+17, Output 5 HK, skor, dan
Reminder Center. Admin KPPN belum bisa melihat atau mengubahnya karena halaman
`/admin-kppn/policy/workdays` masih mock dan diblokir di production. Data 2026 hasil seed hanya
berisi 16 libur nasional tanpa cuti bersama, dan kalender 2027 belum ada. Admin perlu
memasukkan kalender resmi (SKB 3 Menteri) sendiri tanpa deploy.

## Tujuan, non-tujuan, anti-tujuan

- **Tujuan:**
  - pilih tahun, lihat tanggal libur dan hari kerja khusus per bulan;
  - tambah, ubah, dan hapus tanggal beserta keterangannya;
  - setiap perubahan tercatat di audit;
  - lihat contoh dampak terhadap tenggat;
  - tenggat yang melewati pergantian tahun memakai kalender kedua tahun.
- **Non-tujuan:**
  - impor CSV/XLSX;
  - kalender berversi;
  - re-evaluasi delivery reminder (belum ada planner yang menjadwalkan delivery, dan tenggat
    dihitung ulang setiap kali halaman dibuka).
- **Anti-tujuan:**
  - perubahan tanpa jejak audit;
  - Operator mengubah kalender;
  - tahun tanpa data libur dianggap lengkap tanpa peringatan.

## Pendekatan

| Pendekatan | Untung | Rugi |
|---|---|---|
| **A. Editor + audit** (dipilih pemilik) | Admin langsung bisa mengisi 2027 dan memperbaiki 2026; tanpa migration | Input manual sekitar 25 tanggal per tahun |
| B. A + impor CSV | Mengisi satu tahun lebih cepat | Lebih besar; format dan duplikat harus ditangani |
| C. Kalender berversi terikat rule set | Paling sesuai teks FSD §4.24 | Butuh migration dan alur draft/publish kedua untuk sekitar 25 tanggal per tahun |

## Keputusan pemilik

1. Pendekatan A.
2. Konflik FSD §4.24 ("tidak boleh diubah tanpa audit dan proses policy versioning") dengan
   skema TSD §4.5 (tabel `workdays` datar tanpa versi): dipenuhi dengan audit log per perubahan,
   tanpa versioning kalender.

## Desain

### Batasan

- Kalender bersifat global (tabel tanpa `kppn_scope_id`), sama seperti rule set. Perubahan oleh
  satu Admin berlaku untuk semua satker.
- Tidak ada migration. Jenis tanggal dipetakan ke `is_holiday`:
  - **Libur** (libur nasional atau cuti bersama; jenisnya ditulis di keterangan): `true`;
  - **Hari kerja khusus** (Sabtu/Minggu yang dijadikan hari kerja): `false`.
- `(year, date)` unik; `year` diambil dari tanggal.

### Server (`admin-policy.ts` + `policy/workday.workflow.ts`)

- `listWorkdays(year)`: semua baris tahun itu, urut tanggal.
- `upsertWorkday({date, isHoliday, description})`:
  - keterangan wajib;
  - hari kerja khusus hanya boleh pada Sabtu/Minggu;
  - audit `upsert_workday` dengan nilai sebelum dan sesudah.
- `deleteWorkday(date)`: audit `delete_workday`.
- Ketiganya mewajibkan role Admin; Operator ditolak.

### Perbaikan pergantian tahun

- Semua loader kalender memuat baris tahun berjalan dan tahun berikutnya
  (`year in (y, y+1)`):
  - `simulation/calculate.ts`;
  - `domains/output-achievement.queries.ts`;
  - `reminders/active-events.queries.ts` `getWorkdayCalendar`.
- Tahun di [reminders.ts](../../../apps/web/src/server/reminders.ts) dan
  `getActiveReminderEvents` tidak lagi dipatok 2026, melainkan diambil dari tanggal hari ini
  (WIB).
- Daftar libur 2026 yang tertulis di kode (`DEFAULT_CALENDAR`) dihapus; database menjadi satu-satunya
  sumber.

### Halaman `/admin-kppn/policy/workdays`

Halaman mock dan blokir production diganti dengan:

- pilihan tahun (tahun berjalan dan tahun berikutnya);
- ringkasan jumlah libur dan hari kerja khusus;
- peringatan bila tahun itu belum berisi libur, misalnya "tenggat hanya melewati akhir pekan";
- tampilan kalender per bulan dengan tanda libur dan hari kerja khusus;
- tabel tanggal dengan aksi Ubah/Hapus;
- form tambah/ubah: tanggal, jenis (Libur / Hari kerja khusus), keterangan;
- "Contoh dampak": masukkan tanggal BAST, lalu tampil batas H+17; masukkan bulan, lalu tampil
  batas laporan Output 5 HK. Keduanya dihitung dengan formula policy aktif dan kalender yang
  sedang ditampilkan.

Mock `mocks/workdays.ts` dihapus.

## Verifikasi

- **Unit:**
  - pemetaan jenis tanggal;
  - validasi hari kerja khusus hanya pada akhir pekan;
  - tenggat lintas tahun, misalnya Output Desember 2026 dengan libur 1 Januari 2027.
- **Integration** (DB uji terpisah):
  - Admin menambah libur 2027, mengubah keterangannya, lalu menghapusnya, dan audit tercatat;
  - Operator ditolak;
  - hari kerja khusus pada hari Senin ditolak;
  - tenggat lintas tahun memakai libur tahun berikutnya.
- **VPS:** Admin membuka halaman 2026 (16 libur seed), lalu menambah dan menghapus satu tanggal
  uji di 2027. Data 2026 tidak diubah tanpa persetujuan pemilik.

## Diserahkan ke builder

Struktur komponen, nama file, teks label, dan tata letak, selama mengikuti pola halaman Admin
yang ada.
