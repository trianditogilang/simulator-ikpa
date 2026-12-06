# Tarik backup database Simulator IKPA dari VPS ke laptop pemilik (F13-09).
# Dijalankan Task Scheduler (harian + saat logon) dan butuh ssh-agent Windows
# yang sudah memuat kunci SSH (docs/deployment-vps.md). Menyimpan 14 backup
# harian + 12 bulanan, sama dengan VPS (scripts/backup-db.sh).
# Drive E dipilih pemilik (C hampir penuh). Folder sengaja di luar repo: dump
# berisi data pribadi dan tidak boleh ikut git atau build context Docker.
param([string]$dest = 'E:\Project\BackupSimulatorIKPA')
New-Item -ItemType Directory -Force "$dest\daily", "$dest\monthly" | Out-Null
Start-Transcript -Append "$dest\pull.log" | Out-Null

foreach ($kind in 'daily', 'monthly') {
    # BatchMode: gagal cepat (bukan menunggu passphrase) bila ssh-agent kosong.
    scp -p -q -o BatchMode=yes "ubuntu@simulator.ikpa.web.id:backups/$kind/*.dump" "$dest\$kind"
    Write-Output "$(Get-Date -Format s) $kind exit $LASTEXITCODE"
}

Get-ChildItem "$dest\daily\*.dump" | Where-Object LastWriteTime -lt (Get-Date).AddDays(-14) | Remove-Item
Get-ChildItem "$dest\monthly\*.dump" | Where-Object LastWriteTime -lt (Get-Date).AddDays(-366) | Remove-Item
Stop-Transcript | Out-Null
