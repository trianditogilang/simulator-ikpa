# Desain — Editor Rule Set Admin KPPN (UAT-06, V2-AC-17/20)

Tanggal: 2026-12-08 · Task: F13-13 (temuan UAT-06) · Status: disetujui pemilik 2026-12-08

## Maksud

Admin KPPN membuat rule set baru ketika terbit surat Dirjen Perbendaharaan yang mengubah
ketentuan penilaian IKPA. Perubahan bisa mengenai indikator mana pun. Pemakainya Admin KPPN,
bukan programmer, sehingga syarat utamanya mudah dipakai dan sulit salah. Kontrak:
V2-AC-17 (buat, validasi, publish, retire tanpa deploy) dan V2-AC-20 (publish mengevaluasi
jadwal mendatang, snapshot lama mempertahankan versi asal).

## Tujuan, non-tujuan, anti-tujuan

- **Tujuan:** buat versi baru dari rule set aktif, ubah parameternya lewat form per indikator,
  lihat kesalahan langsung dalam bahasa Indonesia, lihat ringkasan perubahan terhadap versi aktif,
  publish, dan retire.
- **Non-tujuan:** mengubah aturan yang tertulis di kode engine (H+17, ambang deviasi 5%, porsi
  Output 30/70, UP/TUP 90/10, tenggat Output); bila surat mengubah aturan seperti itu, tetap
  perlu deploy. Pengelolaan reminder policy (ADM-08) dan pembandingan dua versi sembarang.
- **Anti-tujuan:** Admin harus mengetik JSON; publish yang diam-diam mengubah snapshot lama;
  rule set draft atau rule set tahun lain dipakai untuk menghitung skor satker.

## Batasan

- Rule set bersifat global (tidak per KPPN): publish oleh satu Admin berlaku untuk semua satker
  tahun anggaran itu.
- Skor satker dihitung dari `fiscal_years.active_rule_set_id`, bukan dari resolver tanggal.
- `score_snapshots` menyimpan `rule_set_id` dan `rule_set_version` (immutable).
- `org_reminder_configs` mereferensikan `reminder_policies.id` (cascade), dan policy terikat ke
  `rule_set_id`.
- Belum ada planner yang membuat `notification_deliveries` berstatus `scheduled`; job harian hanya
  memproses yang sudah ada.
- `(year, version)` unik di database.

## Pendekatan

| Pendekatan | Untung | Rugi |
|---|---|---|
| **A. Form per indikator** (dipilih pemilik) | Paling mudah; validasi langsung; ringkasan perubahan | Paling besar; ditekan dengan satu komponen tabel generik |
| B. Editor JSON + validasi + ringkasan | Paling cepat dibangun | Admin harus menulis JSON; rawan salah |
| C. Gabungan form + JSON | Ukuran sedang | Bucket Dispensasi/Revisi DIPA jatuh ke JSON |

Pemilik memilih A karena perubahan dapat mengenai indikator mana pun dan kemudahan adalah tujuan utama.

## Keputusan pemilik

1. **Editor:** form per indikator (A).
2. **Publish langsung berlaku:** saat publish, rule set `published` lain pada tahun yang sama
   otomatis di-retire, dan semua tahun anggaran satker pada tahun itu dipindah ke versi baru.
   Tanggal efektif dicatat sebagai keterangan dari surat (boleh mundur), bukan penjadwalan.
   Snapshot lama tetap pada versi asal. Perhitungan ulang bulan sebelum tanggal efektif memakai
   aturan baru.

## Desain

### Alur Admin

```
Rule Set IKPA → [Buat versi baru dari 2026.1]
  Versi [2026.2]  Nomor surat [S-123/PB/2026]  Tanggal efektif [2026-07-01]  Catatan [...]
→ Editor draft 2026.2
  [Bobot] [Penyerapan] [Revisi DIPA] [Kontraktual] [UP/TUP-KKP] [Dispensasi] [Lainnya]
  ⚠ Bobot indikator berjumlah 98, harus 100
  Ringkasan perubahan vs 2026.1: Bobot Capaian Output 25 → 30 ...
  [Simpan draft] [Publish]
→ Dialog publish: ringkasan perubahan + "2026.1 akan di-retire, N tahun anggaran satker
  dipindah ke 2026.2, snapshot lama tetap" → [Publish]
```

### Bagian form (pemetaan `RuleSetConfig`)

| Tab | Field konfigurasi | Bentuk |
|---|---|---|
| Bobot | `weights` (7 indikator) | daftar label + angka |
| Penyerapan | `absorptionTargets` (jenis belanja × triwulan) | tabel matriks |
| Revisi DIPA | `dipaRevisionBuckets`, `revisionEligibilityCodes` | tabel bucket (tambah/hapus baris) + daftar kode |
| Kontraktual | `contractualWeights`, `contractualDistributionBuckets` | angka + tabel bucket |
| UP/TUP-KKP | `kkpTargets` | daftar key + angka |
| Dispensasi | `dispensationBuckets` | tabel bucket |
| Lainnya | `rounding`, `assumptionWarnings` | pilihan + daftar teks |

Satu komponen generik menangani tiga bentuk: daftar key-angka, tabel baris (bucket), dan daftar
teks. Label bahasa Indonesia per key dalam satu peta label.

### Validasi

- Di klien, setiap perubahan: `ruleSetConfigSchema` (bentuk/angka) dan `validateInvariants`
  (jumlah bobot 100, bucket tidak tumpang tindih), pesan diterjemahkan ke bahasa Indonesia dan
  ditempel ke tab yang bermasalah. Tombol Publish nonaktif selama ada error.
- Di server: simpan draft memvalidasi skema (invariant boleh belum lulus, supaya draft setengah
  jadi bisa disimpan); publish memvalidasi skema + invariant (sudah ada) dan menolak bila gagal.

### Server

- `createDraft`: menerima `effectiveFrom` (bukan dipatok 1 Januari) dan menyalin konfigurasi rule
  set aktif bila tidak diberi konfigurasi; pesan duplikat versi yang jelas.
- **Baru** `updateDraft(ruleSetId, {config, sourceRegulation, changeNotes, effectiveFrom})`: hanya
  untuk status `draft`; audit `update_draft`.
- **Baru** `getRuleSet(ruleSetId)`: detail + konfigurasi untuk editor; dan konfigurasi rule set
  aktif tahun itu sebagai pembanding.
- `publishRuleSet`, dalam satu transaksi: validasi; retire `published` lain di tahun yang sama;
  pindahkan `fiscal_years.active_rule_set_id` tahun itu ke versi baru; tandai
  `skipped` (`RULE_SET_SUPERSEDED`, enum tidak punya `cancelled`) delivery `scheduled` dengan `rule_set_version` lama tahun itu (V2-AC-20 "jadwal
  mendatang"); audit dengan jumlah tahun anggaran yang dipindah.
- `retireRuleSet`: tolak bila rule set itu satu-satunya `published` pada tahunnya (masih default aktif).
- Pengaman: `upsertFiscalYear` Operator hanya menerima rule set `published` pada tahun yang sama
  (saat ini menerima id apa pun, termasuk draft).

### Reminder policy (keputusan builder)

Reminder policy tidak disalin saat membuat draft dan tidak diubah saat publish: policy tetap pada
rule set asalnya dan tetap aktif, sehingga konfigurasi reminder Operator yang mereferensikan policy
tidak hilang. Versioning reminder policy tetap di ADM-08.

### Halaman

- `/admin-kppn/policy/rule-sets`: tombol "Buat versi baru", draft dapat dibuka, aksi retire.
- `/admin-kppn/policy/rule-sets/$ruleSetId`: editor nyata menggantikan mock (`getMockRuleSetById`)
  dan blokir production; read-only untuk `published`/`retired`.

## Verifikasi

- Unit: peta label/penerjemah error, diff ringkasan perubahan.
- Integration (HTTP, DB uji terpisah): buat draft → edit → publish; versi lama `retired`;
  tahun anggaran pindah; snapshot lama tetap `rule_set_id` lama; delivery `scheduled` versi lama
  menjadi `skipped`; Operator tidak dapat memanggil fungsi Admin; Operator tidak dapat memilih
  draft; publish dengan bobot ≠ 100 ditolak.
- VPS: Admin pemilik membuat versi uji, mempublish, lalu mengembalikan dengan versi baru dari
  2026.1 bila perlu (versi tidak bisa dihapus — perlu persetujuan pemilik sebelum uji di produksi).

## Diserahkan ke builder

Struktur komponen, nama file, teks label, dan tata letak tab, selama mengikuti pola admin yang ada.
