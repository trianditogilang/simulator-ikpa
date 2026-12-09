# Observability Baseline — Simulator IKPA

**Status:** Needs Fix (F13-11) — terimplementasi dan teruji lokal 2026-11-25; verifikasi di VPS menunggu F13-09.

> **Catatan ADR-008 (2026-11-15):** Vercel Logs dan layanan observability di luar Indonesia tidak dipakai. Target F13-11 adalah log terstruktur ke stdout dengan rotasi di host VPS dan alert lewat SMTP.

## Available (2026-11-25)

- Satu baris log JSON per request (SSR, server route, server function) dari
  request middleware global `apps/web/src/start.ts`: `requestId`, method, path
  tanpa query, status, `durationMs`; level `error` untuk status ≥ 500.
- Request ID yang sama dikembalikan sebagai header `x-request-id`, dipakai
  respons endpoint job, dan diisi otomatis ke `audit_logs.request_id`
  (`writeAudit` dan mutasi akses di `@simulator-ikpa/access-control`).
- Durasi kalkulasi snapshot (`event: "calculation"`).
- Redaksi: log tidak memuat header, cookie, query string, body, atau penerima
  email; dikunci unit test `server/ops-alert.server.test.ts`.
- Alert `ops_alert` ke `ALERT_EMAIL` lewat SMTP: job gagal, delivery gagal
  ≥ 10% per batch, import macet > 5 menit, publish rule set gagal validasi.
- Rotasi log di host: driver `json-file` 5 × 10 MB per service
  (`docker-compose.yml`).

## Still required

- Verifikasi di VPS (F13-09): rotasi log berjalan, alert tiba lewat Gmail SMTP
  ke penerima `ALERT_EMAIL` yang ditetapkan pemilik.
- Tidak ada pemantau dari luar host: bila aplikasi atau SMTP mati total, tidak
  ada alert email. Uptime check eksternal diputuskan bersama F13-10.

Tidak ada vendor observability atau credential yang diasumsikan aktif oleh
repository. F13-11 belum boleh ditandai Completed tanpa sinkronisasi dengan
platform deployment.
