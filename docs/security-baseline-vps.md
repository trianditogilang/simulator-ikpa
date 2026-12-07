# Security baseline VPS (F13-10)

Pengganti `docs/cloudflare-security-baseline.md` (historis, ADR-008). Berlaku untuk
production `https://simulator.ikpa.web.id` dan compose lokal (staging, amandemen F13-09).

## Kontrol

| Kontrol DoD | Penerapan | Bukti |
|---|---|---|
| TLS | Caddy + Let's Encrypt otomatis (`Caddyfile`, `SITE_ADDRESS` = domain); HTTP → 308 ke HTTPS | F13-09, Session 329 |
| HSTS | `Strict-Transport-Security: max-age=31536000` di `Caddyfile` (tanpa `includeSubDomains`/`preload`: subdomain lain `ikpa.web.id` tidak dipaksa HTTPS) | `curl -I` |
| Firewall host | UFW hanya 22/80/443 TCP; security group Tencent sama | F13-09, Session 329 |
| SSH | Hanya kunci; login kata sandi mati | F13-09, Session 329 |
| Rate limit login, daftar, reset kata sandi, OTP | Better Auth, disimpan di tabel `auth_rate_limits` (per IP + kuota per email) — `apps/web/src/server/auth.server.ts` | MIG-03 |
| Rate limit server function | 300 request/menit per IP untuk seluruh `/_serverFn/*` → 429 + log `rate_limited` — `apps/web/src/start.ts` | uji lokal Session 331 |
| Rate limit upload dan export | 10/menit per satker di `uploadImportFn` dan `requestOperatorXlsxFn` — `apps/web/src/server/rate-limit.server.ts` | unit test |
| Demo publik (DEMO-01) | `POST /api/auth/demo/start` tanpa login: 3 sandbox per IP per 24 jam (Better Auth, `auth_rate_limits`) dan 100 sandbox aktif; satker demo di lingkup KPPN `DEMO`, dihapus job tiap jam setelah 24 jam; email ke `@demo.invalid` tidak pernah dikirim | integration DEMO-01 |
| Endpoint job | `/api/jobs/*` 404 dari luar (Caddy); scheduler memanggil lewat jaringan internal dengan Bearer `JOB_SECRET` | MIG-04, F13-09 |
| Data sensitif tidak di-cache | `Cache-Control: no-store` untuk `/_serverFn/*`, `/api/*`, `/operator*`, `/admin-kppn*` (Caddy, menimpa header aplikasi) | `curl -I` |
| CSRF server function | `createCsrfMiddleware` TanStack Start dengan `origin: APP_URL` (Caddy meneruskan HTTP, jadi origin request bukan origin publik). Request tanpa `Sec-Fetch-Site`/`Origin`/`Referer` ditolak 403. Better Auth memeriksa origin sendiri | uji lokal Session 331 |
| Batas body | 15 MB di Caddy (berkas 10 MB base64) | MIG-02 |
| Mitigasi DDoS | Keputusan pemilik 2026-12-07: UFW + rate limit di atas, tanpa layanan anti-DDoS terkelola. VPS dibeli lewat panel penyedia (tanpa akses konsol Tencent) dan penyedia tidak dapat memastikan Anti-DDoS Basic. Firewall panel penyedia berisi aturan Allow/Drop All bergantian; penyaringan port efektif dipegang UFW | ADR-008 |

## Mengapa rate limit di aplikasi

Image `caddy:2` resmi tidak punya rate limit; plugin `caddy-ratelimit` butuh image
kustom (xcaddy) yang harus dirawat sendiri. Keputusan pemilik 2026-12-07: pembatas di
aplikasi. Penghitung server function disimpan di memori proses (satu container `app`);
bila aplikasi dijalankan lebih dari satu proses, pindahkan ke tabel `auth_rate_limits`.
Batas sengaja longgar karena banyak satker berbagi satu alamat NAT kantor.

## Pemeriksaan setelah update

```sh
curl -sI https://simulator.ikpa.web.id | grep -i strict-transport
curl -sI https://simulator.ikpa.web.id/operator | grep -i cache-control   # no-store
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'origin: https://evil.example' \
  https://simulator.ikpa.web.id/_serverFn/x                              # 403
curl -s -o /dev/null -w '%{http_code}\n' https://simulator.ikpa.web.id/api/jobs/reminders/daily  # 404
```

## Belum tercakup

- HTTP/3: Caddy mengiklankan `h3`, tetapi UDP 443 tertutup; browser memakai HTTPS
  biasa. Opsional: `sudo ufw allow 443/udp` dan aturan UDP 443 di security group.
- Uptime check dari luar host (observability baseline) tidak dipasang.
