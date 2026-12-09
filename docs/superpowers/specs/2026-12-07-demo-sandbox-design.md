# DEMO-01 — Sandbox demo per pengunjung (desain)

Disetujui pemilik 2026-12-07. Task: `docs/TASK-LIST-Simulator-IKPA.md` DEMO-01.

## Maksud

Pengunjung umum dapat mencoba fitur Operator Satker (mengisi data, menyimulasikan
nilai IKPA) tanpa mendaftar dan tanpa mengaku sebagai satker sungguhan. Tidak ada
demo untuk Admin KPPN.

- **Tujuan:** sekali klik "Coba Demo" langsung masuk dashboard Operator berisi data
  contoh milik pengunjung itu sendiri.
- **Bukan tujuan:** demo Admin, akun demo bersama, kalkulator publik tanpa login,
  memperpanjang umur sandbox.
- **Gagal walau jalan:** sandbox bisa membaca/mengubah satker asli, terlihat oleh
  Admin KPPN Malang, mengirim email, memblokir pendaftaran satker asli, atau
  menghabiskan sumber daya VPS 4 GB.

## Pendekatan

| Opsi | Keputusan |
|---|---|
| A. Sandbox per pengunjung (KPPN demo terpisah, hapus 24 jam) | **Dipilih pemilik** |
| B. Satu akun demo bersama hanya-baca | Ditolak: tidak bisa mencoba mengisi data |
| C. Kalkulator publik tanpa login | Ditolak: bukan alur Operator sungguhan |

Cara membuat sesi: endpoint plugin Better Auth `POST /api/auth/demo/start` yang
membuat user lewat `internalAdapter.createUser` lalu `createSession` +
`setSessionCookie`. Plugin `anonymous` resmi ditolak karena butuh kolom baru
(migrasi) dan tetap tidak membuat satker.

## Rancangan

1. **Buat sandbox** (`apps/web/src/server/auth.server.ts` plugin `demo-sandbox`,
   `apps/web/src/server/demo.server.ts`): user `demo-<8 hex>@demo.invalid`
   (`emailVerified`, tanpa kata sandi), satker `DEMO-<8 HEX>` bernama
   `Satker Demo <8 HEX>` di lingkup KPPN `DEMO` ("KPPN Demo", dibuat bila belum
   ada), tahun anggaran 2026, akses Operator aktif, jendela update target, dan
   data contoh seed bagian 12–19 (`packages/db/src/sample-data.ts`, dipakai juga
   oleh `seed.ts`). Konfigurasi pengingat (bagian 9) sengaja tidak dibuat. Sesi
   `dontRememberMe` (1 hari, cookie sesi browser), tanpa langkah OTP.
2. **Batas:** 3 sandbox per IP per 24 jam (aturan rate limit Better Auth
   `/demo/start`, disimpan di `auth_rate_limits`) → 429; 100 sandbox aktif
   (jumlah satker di lingkup `DEMO`) → 503 "Demo sedang penuh, coba lagi nanti."
3. **Isolasi:** satker demo berada di lingkup KPPN sendiri, jadi guard F13-02
   (`assertOperatorOrgScope`, filter `kppnScopeId` Admin) berlaku tanpa kode baru.
   `registerSatkerForUser` tidak lagi jatuh ke "lingkup mana saja" (bisa
   mengambil lalu mengganti nama lingkup `DEMO`). `findSatkerTakenMessage`
   mengabaikan satker demo, agar satker demo yang diganti namanya tidak
   memblokir Daftar satker asli.
4. **Tanpa email:** `sendMail` membuang penerima `@demo.invalid`; surat tanpa
   penerima tersisa dilewati. Ini satu-satunya jalur email (OTP, undangan,
   reminder, alert). Aplikasi tidak menjadwalkan reminder untuk satker baru.
   Ganti email/kata sandi/profil sendiri sudah ditutup untuk semua akun
   (`disabledPaths`); Lupa kata sandi untuk email demo tidak pernah terkirim.
5. **Penghapusan:** `POST /api/jobs/demo/cleanup` (Bearer `JOB_SECRET`, 404 dari
   luar lewat Caddy) menghapus satker di lingkup `DEMO` dan user
   `@demo.invalid` yang berumur > 24 jam; cascade menghapus tahun anggaran dan
   seluruh data, sesi, akses, dan simulasi. Scheduler compose: setiap jam menit 5.
6. **UI:** tombol "Coba Demo" + keterangan di hero halaman depan
   (`components/public/try-demo-button.tsx`); banner "Mode Demo — data contoh,
   dihapus otomatis 24 jam setelah dibuat." di layout Operator bila kode satker
   aktif berawalan `DEMO-` (kode asli selalu 6 digit).

## Keputusan builder

- Tanpa transaksi database saat membuat sandbox: sandbox setengah jadi tetap
  terhapus job setelah 24 jam (`ponytail:` di kode).
- Cek batas total dihitung lalu insert; lonjakan bersamaan dapat melewati 100
  sedikit, dibatasi oleh limit per IP.
- Data contoh tetap bertanggal Jan–Sep 2026 (satker 411782 di seed).
- Menu Import tetap nonaktif untuk semua akun; tidak ada pembatasan tambahan.

## Verifikasi

`apps/web/src/server/integration/demo-sandbox-http.integration.test.ts`
(lewat `scripts/run-f13-02-integration.mjs`): sandbox dibuat di lingkup `DEMO`
dengan data contoh dan banner; tidak bisa membaca/menulis satker asli; tidak
terlihat di daftar satker dan akses Admin; 429 pada sandbox ke-4 dari IP yang
sama; 503 saat 100 aktif; job menolak tanpa secret, menghapus sandbox > 24 jam
beserta datanya dan sesinya, dan mempertahankan yang baru.
`apps/web/src/server/mailer.server.test.ts`: tidak ada email ke akun demo.
