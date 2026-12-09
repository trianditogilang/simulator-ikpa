#!/bin/sh
# Backup harian PostgreSQL di VPS (F13-09). Dijalankan cron host user `ubuntu`:
#   0 2 * * * sh /home/ubuntu/simulator-ikpa/scripts/backup-db.sh >> /home/ubuntu/backups/backup.log 2>&1
# Menyimpan 14 backup harian + 12 bulanan (tanggal 1). Format pg_dump custom (-Fc);
# kembalikan dengan pg_restore (docs/deployment-vps.md). Salinan di luar VPS
# ditarik laptop pemilik dengan scripts/pull-backup.ps1.
set -eu
cd "$(dirname "$0")/.."
dir="${BACKUP_DIR:-$HOME/backups}"

# Gagal di langkah mana pun -> email ke ALERT_EMAIL. Image aplikasi tidak bisa
# `require("nodemailer")` (sudah di-bundle), image migrate bisa.
# ponytail: butuh image simulator-ikpa-migrate; setelah `docker image prune -a`, jalankan `docker compose build migrate`.
alert() {
	docker run --rm --env-file .env simulator-ikpa-migrate node -e '
		const p = process.env;
		require("nodemailer")
			.createTransport({ host: p.SMTP_HOST, port: +p.SMTP_PORT, secure: +p.SMTP_PORT === 465, auth: { user: p.SMTP_USER, pass: p.SMTP_PASSWORD } })
			.sendMail({ from: p.NOTIFICATION_SENDER_EMAIL, to: p.ALERT_EMAIL, subject: "[Simulator IKPA] Backup database gagal", text: "Backup harian gagal pada " + new Date().toISOString() + ". Lihat ~/backups/backup.log di VPS." })
			.catch((e) => { console.error("alert gagal:", e.code); process.exit(1); });
	' || true
}
trap 'rc=$?; [ "$rc" -eq 0 ] || { echo "$(date -Is) GAGAL (exit $rc)"; alert; }' EXIT

mkdir -p "$dir/daily" "$dir/monthly"
rm -f "$dir"/daily/*.tmp
file="$dir/daily/simulator_ikpa-$(date +%F).dump"
# Ditulis ke .tmp dulu supaya file setengah jadi tidak pernah terlihat sebagai backup.
docker compose exec -T db pg_dump -U ikpa -Fc simulator_ikpa > "$file.tmp"
mv "$file.tmp" "$file"
if [ "$(date +%d)" = 01 ]; then cp -p "$file" "$dir/monthly/"; fi

find "$dir/daily" -name '*.dump' -mtime +13 -delete
find "$dir/monthly" -name '*.dump' -mtime +365 -delete
echo "$(date -Is) OK $file $(du -h "$file" | cut -f1)"
