# Backup & Recovery Guide — Android Billing Timer Controller

## 1. Penyimpanan Data Persisten (Windows Host)

Seluruh data operasional disimpan pada drive `D:\BillingTimer\` menggunakan Docker bind mount agar aman meskipun container dihapus atau dibuat ulang:

- `D:\BillingTimer\database\postgres_data` — Data PostgreSQL 16
- `D:\BillingTimer\backups\daily` — Backup harian (retensi 7 hari)
- `D:\BillingTimer\backups\weekly` — Backup mingguan (retensi 30 hari)
- `D:\BillingTimer\logs\` — Log backend, Mosquitto MQTT, dan Nginx

---

## 2. Backup Otomatis

1. **Via Docker (`postgres_backup` service)** pada `docker-compose.prod.yml`:
   - Menjalankan `pg_dump` setiap 24 jam ke `D:\BillingTimer\backups\daily\billing_timer_YYYYMMDD_HHMMSS.sql.gz`.
   - Menghapus backup lebih lama dari 7 hari secara otomatis.

2. **Via Windows Task Scheduler (`backup-postgres.ps1`)**:
   ```powershell
   # Backup harian manual
   .\scripts\windows\backup-postgres.ps1

   # Backup mingguan
   .\scripts\windows\backup-postgres.ps1 -Weekly
   ```

---

## 3. Prosedur Recovery / Restore

1. Pastikan container `billing_postgres` dalam keadaan berjalan.
2. Jalankan script restore:
   ```powershell
   .\scripts\windows\restore-postgres.ps1 -BackupFile "D:\BillingTimer\backups\daily\billing_timer_20261127_000000.sql.zip"
   ```
3. Script akan otomatis menghentikan `billing_backend`, mengimpor dump SQL ke `billing_timer_db`, dan menyalakan kembali `billing_backend`.
4. Verifikasi kesehatan API:
   ```powershell
   curl http://localhost/api/v1/health
   ```
