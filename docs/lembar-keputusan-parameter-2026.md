# Lembar Keputusan Parameter IKPA 2026 — Simulator IKPA

**Untuk:** Admin KPPN / pejabat pengampu regulasi IKPA yang ditunjuk sebagai approver
**Dasar:** `docs/regulatory-verification-2026.md` §3–4 (21 parameter `needs_verification`)
**Nilai yang tercantum:** nilai yang dipakai aplikasi di production per 2026-12-09
(rule set `2026.1` dan 6 kebijakan reminder; dicek langsung ke database production).

> Simulator bukan sumber nilai resmi OMSPAN. Lembar ini meminta persetujuan atas
> nilai yang dipakai simulasi, atau koreksinya, beserta sumber resminya.

**Cara mengisi:** beri tanda ☑ pada **Setuju** atau **Ubah**. Bila Ubah, tulis nilai
yang benar. Isi kolom **Sumber** dengan nomor naskah dan halaman/lampiran (contoh:
"PER-5/PB/2024 Lampiran II hlm. 14") atau keputusan internal (contoh: "Keputusan Kepala
KPPN tgl …"). Paraf tiap baris, lalu tanda tangani blok pengesahan.

## A. Parameter penilaian (8) — butuh naskah/lampiran resmi

| ID | Parameter | Nilai yang dipakai aplikasi | Keputusan | Sumber resmi | Paraf |
|---|---|---|---|---|---|
| REG-004 | Pembulatan | Half-up, 2 desimal pada nilai indikator dan total | ☐ Setuju ☐ Ubah: ………… | | |
| REV-005 | Kode akun revisi yang dihitung | 14 kode pagu tetap: 201, 211, 212, 213, 217, 220, 221, 222, 225, 226, 229, 231, 236, 239; revisi pagu berubah/DIPA awal tidak dihitung | ☐ Setuju ☐ Ubah: ………… | | |
| DEV-004 | Nilai Deviasi Hal III DIPA di atas 5% | Deviasi ≤ 5% → 100; di atas 5% → 100 − deviasi (linear) | ☐ Setuju ☐ Ubah: ………… | | |
| ABS-006 | Batas nilai Penyerapan per jenis belanja | Maksimal 100: min(100, realisasi ÷ pagu ÷ target × 100) | ☐ Setuju ☐ Ubah: ………… | | |
| KON-006 | Nilai Kontrak Dini (KD) | (Σ poin kontrak Pra-DIPA [120] + Σ poin kontrak s.d. 31 Maret [110]) ÷ jumlah kontrak s.d. 31 Maret; nilai akhir = DAK 20% + KD 40% + AK53 40% | ☐ Setuju ☐ Ubah: ………… | | |
| TAG-003 | Pengecualian belanja pegawai pada Penyelesaian Tagihan | SPM-LS belanja pegawai dikeluarkan dari pembilang dan penyebut; hanya tagihan kontraktual yang dihitung | ☐ Setuju ☐ Ubah: ………… | | |
| UPT-006 | Komponen Setoran TUP | Nilai = 100 − (total setoran TUP ÷ total TUP × 100), batas 0–100; tanpa TUP = 100; setoran tanpa TUP = 0. Bobot dalam UP/TUP tunai: Ketepatan 50%, GUP sebulan 25%, Setoran TUP 25% | ☐ Setuju ☐ Ubah: ………… | | |
| OUT-004 | Capaian Output bulan Desember | Desember (atau PCRO 100%) memakai min(RVRO ÷ Volume DIPA × 100, 100); Januari–November memakai min(PCRO ÷ TPCRO × 100, 100); PCRO 0% → 0 | ☐ Setuju ☐ Ubah: ………… | | |

## B. Kebijakan reminder (13) — cukup keputusan internal KPPN

H-n = pengingat dikirim n hari sebelum tenggat (H-0 = hari tenggat). "Wajib" berarti
satker tidak dapat mematikan pengingat tersebut.

**B1. Reminder yang sudah ada di aplikasi**

| ID register | Reminder di aplikasi | Nilai yang dipakai aplikasi | Keputusan | Sumber | Paraf |
|---|---|---|---|---|---|
| REM-005 | Penyelesaian Tagihan SPM-LS (H+17 hari kerja sejak BAST/BAPP) | Wajib; H-17, H-10, H-5, H-0 hari kerja; pukul 08.00 WIB | ☐ Setuju ☐ Ubah: ………… | | |
| REM-006 | Revolving GUP (minimal sebulan sekali) | Wajib; H-15, H-7, H-3, H-0 hari kalender; pukul 09.00 WIB | ☐ Setuju ☐ Ubah: ………… | | |
| REM-009 | Laporan Capaian Output (5 hari kerja bulan berikutnya) | Wajib; H-4, H-2, H-0 hari kerja; pukul 08.00 WIB | ☐ Setuju ☐ Ubah: ………… | | |
| REM-010 | Dispensasi SPM akhir tahun (TW IV) | Disarankan (boleh dimatikan); H-20, H-14, H-7, H-0 hari kalender; pukul 08.00 WIB | ☐ Setuju ☐ Ubah: ………… | | |
| REM-011 | Revisi DIPA triwulanan | Wajib; H-14, H-7, H-3, H-0 hari kalender; pukul 09.00 WIB | ☐ Setuju ☐ Ubah: ………… | | |
| — | Pemutakhiran target Capaian Output (10 hari kerja awal triwulan) | Wajib; H-10, H-3, H-0 hari kerja; pukul 09.00 WIB (tidak ada di register; tambahan aplikasi) | ☐ Setuju ☐ Ubah: ………… | | |
| REM-014 | Penerima wajib tiap reminder | Tagihan: PPK, Bendahara · GUP: Bendahara, KPA · Laporan Output: Operator (kode `operator_sakun`), PPK · Dispensasi: KPA, PPK, Bendahara · Revisi DIPA: PPK, KPA · Target Output: PPK, KPA, Operator (kode `operator_sakun`) | ☐ Setuju ☐ Ubah: ………… | | |

**B2. Reminder di register yang belum ada di aplikasi**

| ID register | Reminder | Keputusan |
|---|---|---|
| REM-001 | Pemutakhiran RPD | ☐ Tidak dipakai ☐ Perlu ditambah, jadwal: ………… |
| REM-002 | Kesenjangan penyerapan akhir triwulan | ☐ Tidak dipakai ☐ Perlu ditambah, jadwal: ………… |
| REM-003 | Kontrak dini sebelum 31 Maret | ☐ Tidak dipakai ☐ Perlu ditambah, jadwal: ………… |
| REM-004 | Kontrak belanja modal (53) akhir triwulan | ☐ Tidak dipakai ☐ Perlu ditambah, jadwal: ………… |
| REM-007 | Setoran TUP | ☐ Tidak dipakai ☐ Perlu ditambah, jadwal: ………… |
| REM-008 | Target KKP akhir triwulan | ☐ Tidak dipakai ☐ Perlu ditambah, jadwal: ………… |
| REM-012 | Ringkasan IKPA mingguan (Senin 07.00 WIB) | ☐ Tidak dipakai ☐ Perlu ditambah, jadwal: ………… |

"Tidak dipakai" menutup parameter tersebut sebagai keputusan resmi; "Perlu ditambah"
menjadi permintaan fitur setelah go-live.

## Pengesahan

Saya telah memeriksa nilai di atas dan menyetujui keputusan yang tertera.

| | |
|---|---|
| Nama | |
| Jabatan | |
| NIP | |
| Unit | |
| Tanggal | |
| Tanda tangan | |

## Hasil keputusan — 2026-12-09

Pemilik produk menyatakan seluruh nilai di Bagian A dan B1 **disetujui** sebagaimana
tercantum, dan reminder di Bagian B2 **tidak dipakai** untuk saat ini; tanpa surat
resmi. Bila kelak diperlukan pembaruan, pemilik memperbarui fitur/nilai lewat aplikasi.
Status ke-21 parameter di register: `accepted_by_owner`.

## Tindak lanjut (diisi tim proyek)

Setelah lembar ditandatangani: status tiap ID di `docs/regulatory-verification-2026.md`
diubah ke `verified` beserta sumber dan nama approver; nilai yang berubah diterapkan
lewat editor Rule Set atau Kebijakan Reminder (tercatat di audit); butir checklist
parameter dicentang hanya bila 21/21 selesai.
