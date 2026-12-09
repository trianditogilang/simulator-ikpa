# Deployment VPS Indonesia (F13-09, ADR-008)

Runbook untuk menjalankan Simulator IKPA di VPS Tencent Cloud region Indonesia
dengan `docker compose` (aplikasi + PostgreSQL 16 + cron `scheduler` + Caddy).
Secret hanya ada di `~/simulator-ikpa/.env` pada VPS (mode `600`), tidak pernah
di-commit. Pertama kali dijalankan 2026-12-06 (DEVLOG Session 329).

| Item | Nilai |
|---|---|
| Host | Tencent Cloud Indonesia, Ubuntu 24.04 LTS, 2 vCPU / 4 GB / 60 GB, swap 1,9 GB, zona waktu `Asia/Jakarta` |
| Alamat | `https://simulator.ikpa.web.id` (A record di panel DNS registrar `ikpa.web.id`) |
| User SSH | `ubuntu`, hanya kunci SSH (`/etc/ssh/sshd_config.d/00-hardening.conf`) |
| Port terbuka | 22, 80, 443 (firewall konsol Tencent + UFW) |
| Branch | `staging` (stack ADR-008 belum di-merge ke `main`) |

Semua perintah `bash` dijalankan di VPS dalam `~/simulator-ikpa`, bukan di
PowerShell laptop: tanpa `.env` server, `docker compose` lokal gagal dengan
"... wajib diisi".

## 1. Host

```bash
sudo apt update && sudo apt full-upgrade -y
sudo timedatectl set-timezone Asia/Jakarta
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin no\n' | sudo tee /etc/ssh/sshd_config.d/00-hardening.conf
sudo sshd -t && sudo systemctl restart ssh
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw --force enable
```

File `00-` harus menang atas `50-cloud-init.conf` (nilai pertama yang dibaca
berlaku). Docker memakai repository apt resmi (`docker.sources`, suite `noble`):
`docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin`,
lalu `sudo usermod -aG docker ubuntu` dan login ulang. Compose ≥ v2.23 wajib
karena `configs.content` (crontab scheduler). Port yang di-publish Docker
melewati UFW; yang publik hanya 80/443, PostgreSQL terikat `127.0.0.1`.

## 2. Kode dan `.env`

```bash
cd ~ && git clone -b staging https://github.com/trianditogilang/simulator-ikpa.git && cd simulator-ikpa
umask 077; printf 'POSTGRES_PASSWORD=%s\nBETTER_AUTH_SECRET=%s\nJOB_SECRET=%s\n' "$(openssl rand -hex 24)" "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env
printf 'SITE_ADDRESS=simulator.ikpa.web.id\nAPP_URL=https://simulator.ikpa.web.id\nSMTP_HOST=smtp.gmail.com\nSMTP_PORT=465\n' >> .env
printf 'SMTP_USER=%s\nNOTIFICATION_SENDER_EMAIL=%s\n' <akun>@gmail.com <akun>@gmail.com >> .env
read -rsp 'App Password Gmail: ' P; echo; echo "SMTP_PASSWORD=${P// /}" >> .env; unset P
echo 'ALERT_EMAIL=<penerima>' >> .env
```

Cek tanpa menampilkan secret:
`sed -E 's/^(POSTGRES_PASSWORD|BETTER_AUTH_SECRET|JOB_SECRET|SMTP_PASSWORD)=.*/\1=***/' .env`.
`SMTP_PASSWORD` wajib **App Password** 16 huruf (akun Gmail dengan Verifikasi
2 Langkah); sandi biasa ditolak `534 5.7.9 Application-specific password required`.

## 3. Build, migrate, seed

```bash
docker compose config --quiet && echo OK
docker compose build app
docker compose up -d db
docker compose run --rm migrate
docker compose run --rm --build -e SEED_REFERENCE_ONLY=1 migrate npm run seed --workspace @simulator-ikpa/db
```

`SEED_REFERENCE_ONLY=1` hanya mengisi data acuan (bagian 1–11 `seed.ts`: KPPN-032,
satker 411782, 2 Admin + 1 Operator tanpa kata sandi, rule set 2026.1, kalender,
tahun anggaran, jendela update); transaksi contoh bagian 12–19 dilewati. Akun
membuat kata sandi lewat **Lupa kata sandi** (OTP email).

## 4. Jalankan dan verifikasi

```bash
docker compose up -d
docker compose ps                                   # db, app, scheduler, proxy: Up
docker compose logs proxy 2>&1 | grep -i "certificate obtained"
```

| Cek | Bukti 2026-12-06 |
|---|---|
| `curl -sI https://…` | `200`, `X-Request-Id` ada |
| `curl -sI http://…` | `308` ke HTTPS |
| `POST /api/jobs/reminders/send` dari luar | `404` |
| OTP Lupa kata sandi | tiba di Gmail; Admin berhasil masuk |
| Cookie sesi | `__Secure-better-auth.session_token`, Secure + HttpOnly |
| `docker compose logs scheduler` | JSON `sent`/`processed` tiap 10/15 menit |
| `docker inspect … LogConfig` | `json-file`, 5 × 10m |
| Alert (DB dihentikan, panggil job daily) | log `ops_alert` tanpa `ops_alert_failed`; email `[Simulator IKPA] Job reminders/daily gagal` tiba |

Uji login SMTP tanpa aplikasi (image app tidak bisa `require("nodemailer")`):

```bash
docker run --rm --env-file .env simulator-ikpa-migrate node -e "require('nodemailer').createTransport({host:process.env.SMTP_HOST,port:+process.env.SMTP_PORT,secure:true,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASSWORD}}).verify().then(()=>console.log('LOGIN-GMAIL-OK'),e=>console.log('GAGAL',e.code,e.responseCode,e.response))"
```

Catatan: Better Auth menjawab `200` untuk permintaan OTP walau SMTP gagal
(anti-enumerasi) dan kegagalan itu belum tercatat di log; jalankan uji di atas
bila OTP tidak tiba.

## 5. Update versi dan rollback

```bash
git log --oneline -1                 # catat commit yang sedang jalan (titik rollback)
sh scripts/backup-db.sh              # backup sebelum update
git pull
docker compose build app && docker compose run --rm --build migrate && docker compose up -d
docker compose up -d --force-recreate proxy   # wajib bila Caddyfile berubah (F13-10)
docker compose up -d --force-recreate scheduler   # wajib bila crontab di docker-compose.yml berubah (DEMO-01)
```

Rollback aplikasi: `git checkout <commit-sebelumnya>`, lalu `docker compose build app && docker compose up -d`.
Bila migration baru sudah mengubah skema, pulihkan juga database dari backup
sebelum update (§6). Kembali ke branch: `git checkout staging`.
Migration yang hanya menambah atau memvalidasi constraint (0010–0012) tidak perlu
dipulihkan: kode lama tetap berjalan di atas skema baru.
App butuh beberapa detik untuk boot (Caddy menjawab `502` sementara); tunggu dengan
`until curl -sfo /dev/null https://simulator.ikpa.web.id; do sleep 1; done`.
Latihan 2026-12-09: mundur 3,7 dtk, maju kembali 4,5 dtk (image dari build cache).

## 5a. Rotasi secret

Simpan salinan `.env` dulu dan hapus setelah selesai (berisi secret lama):
`cp -p .env ~/env.bak`. Rotasi bila secret bocor, orang yang memegangnya
berganti, atau setahun sekali. Tidak ada secret yang ditampilkan di terminal.

```bash
rot() { sed -i "s|^$1=.*|$1=$2|" .env; }   # ganti satu baris .env

# JOB_SECRET — app + scheduler dibuat ulang; tanpa dampak bagi pengguna.
rot JOB_SECRET "$(openssl rand -hex 32)" && docker compose up -d
docker compose exec -T scheduler sh -c 'wget -q -O- --header "Authorization: Bearer $JOB_SECRET" --post-data "" http://app:3000/api/jobs/import/process; echo " exit=$?"'

# BETTER_AUTH_SECRET — semua sesi dan perangkat tepercaya gugur, semua orang
# login ulang + OTP perangkat baru. Aman karena TOTP dimatikan (cek dulu = 0).
docker compose exec -T db psql -U ikpa -d simulator_ikpa -tAc "SELECT count(*) FROM auth_two_factors"
rot BETTER_AUTH_SECRET "$(openssl rand -hex 32)" && docker compose up -d

# POSTGRES_PASSWORD — ubah di database dulu (socket lokal container tanpa sandi),
# lalu .env; db dan app dibuat ulang (jeda beberapa detik).
P=$(openssl rand -hex 24)
docker compose exec -T db psql -U ikpa -d simulator_ikpa -c "ALTER USER ikpa PASSWORD '$P'" && rot POSTGRES_PASSWORD "$P" && unset P && docker compose up -d
docker compose run --rm migrate          # tersambung dengan sandi baru
```

`SMTP_PASSWORD`: buat App Password baru di akun Google pengirim, isi dengan
`read -rsp 'App Password Gmail: ' P; echo; rot SMTP_PASSWORD "${P// /}"; unset P`,
`docker compose up -d`, uji login SMTP (§4), lalu cabut App Password lama di Google.

Setelah tiap rotasi: `curl -sI https://simulator.ikpa.web.id | head -1` = 200 dan
`docker compose logs --since 5m app | grep -ci error` tidak bertambah. Gagal →
`cp -p ~/env.bak .env && docker compose up -d` (untuk `POSTGRES_PASSWORD`,
kembalikan juga sandi lama dengan `ALTER USER`). Selesai → `rm ~/env.bak`.

## 6. Backup dan restore

- VPS: cron user `ubuntu` (`crontab -l` harus **satu** baris)
  `0 2 * * * sh /home/ubuntu/simulator-ikpa/scripts/backup-db.sh >> /home/ubuntu/backups/backup.log 2>&1`.
  [`scripts/backup-db.sh`](../scripts/backup-db.sh) menulis `pg_dump -Fc` ke
  `~/backups/daily` (14 hari) dan salinan tanggal 1 ke `~/backups/monthly`
  (12 bulan); gagal → email ke `ALERT_EMAIL` lewat image `simulator-ikpa-migrate`
  (bangun ulang dengan `docker compose build migrate` bila image terhapus).
- Salinan di luar VPS (Indonesia, keputusan pemilik 2026-12-06): laptop pemilik,
  `E:\Project\BackupSimulatorIKPA`, ditarik [`scripts/pull-backup.ps1`](../scripts/pull-backup.ps1)
  oleh Task Scheduler `Simulator IKPA - Tarik Backup` (harian 09.00 + saat logon,
  jalan begitu laptop menyala bila terlewat). Butuh layanan `ssh-agent` Windows
  (Automatic) berisi kunci SSH. `monthly exit 1` di `pull.log` normal sampai ada
  backup bulanan pertama. Folder sengaja di luar repo: dump berisi data pribadi.

Uji restore (2026-12-06: `users|rule_sets|organizations` = `3|1|1` di kedua database; SHA-256 laptop = VPS):

```bash
f=$(ls -t ~/backups/daily/*.dump | head -1)
docker compose exec -T db createdb -U ikpa restore_test
docker compose exec -T db pg_restore -U ikpa --no-owner -d restore_test < "$f"
for d in simulator_ikpa restore_test; do docker compose exec -T db psql -U ikpa -d $d -tAc "select '$d', (select count(*) from users), (select count(*) from rule_sets), (select count(*) from organizations)"; done
docker compose exec -T db dropdb -U ikpa restore_test
```

Pemulihan nyata ke database utama (aplikasi dihentikan dulu; jalur ini belum
dilatih, uji dulu ke `restore_test` seperti di atas):

```bash
docker compose stop app scheduler
docker compose exec -T db pg_restore -U ikpa --clean --if-exists --no-owner -d simulator_ikpa < "$f"
docker compose start app scheduler
```

## 7. Mesin pencari (SEO-01)

Judul, deskripsi, Open Graph (`apps/web/src/routes/__root.tsx`), canonical `/`,
`/robots.txt` (area login Operator/Admin dan `/api/` diblokir), dan `/sitemap.xml`
ikut aplikasi. Pendaftaran Google Search Console:

1. Property **Domain** `ikpa.web.id` → salin record TXT `google-site-verification=…`
   → panel DNS: Type `TXT`, Name `@` → Verify (biarkan record tetap ada).
2. Sitemaps → `https://simulator.ikpa.web.id/sitemap.xml`.
3. URL Inspection `https://simulator.ikpa.web.id/` → Request indexing.
4. Opsional: Bing Webmaster Tools → impor dari Google Search Console.

## 8. Belum tercakup

- Lingkungan (keputusan pemilik 2026-12-06): VPS ini adalah production;
  staging adalah `docker compose` di laptop pemilik dengan stack yang sama.
  UAT F13-13 dijalankan di sini sebelum satker diundang, lalu akun dan data uji
  dibersihkan.
- Security baseline F13-10 (HSTS, `no-store`, CSRF, rate limit, DDoS) ada di
  `docs/security-baseline-vps.md`, termasuk pemeriksaan `curl` setelah update.
  HTTP/3 opsional: UDP 443 belum dibuka, browser memakai HTTPS biasa.
