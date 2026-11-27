# Cloud Integration Architecture (Phase 6)

## Prinsip Utama

- **Local-First Authority**: Windows Local Server tetap menjadi satu-satunya otoritas untuk sesi timer, perangkat, dan penguncian layar di lokasi.
- **Zero Cloud Dependency**: Jika koneksi internet atau VPS Cloud mati, seluruh fungsi lokal (Start, Pause, Resume, Extend, Stop, Lock, Black Screen) tetap berjalan normal tanpa gangguan.
- **Outbound Encrypted Sync**: Local Server memulai koneksi **keluar (outbound)** melalui HTTPS/TLS ke VPS Cloud sehingga tidak perlu membuka port inbound pada router cabang.

---

## Arsitektur Multi-Cabang

```
[Cabang 1: Windows Local Server] ──HTTPS Outbound──┐
[Cabang 2: Windows Local Server] ──HTTPS Outbound──┼──> [VPS Cloud Aggregator + Remote Dashboard]
[Cabang N: Windows Local Server] ──HTTPS Outbound──┘
```

1. **Sinkronisasi Terjadwal**: `CloudSyncService` di NestJS berjalan setiap 5 menit (`@Cron('0 */5 * * * *')`) jika `CLOUD_SYNC_ENABLED=true`.
2. **Checksum & State Tracking**: Setiap sinkronisasi menghitung SHA-256 `localChecksum` dan mencatat status (`PENDING`, `SYNCED`, `ERROR`) di tabel `cloud_sync_state`.
3. **Cloud Backup**: Backup `.sql.zip` dari `D:\BillingTimer\backups\` dapat diunggah secara periodik ke object storage (S3/GCS/B2) menggunakan rclone atau script terjadwal.
4. **Secure Remote Access**: Gunakan **Cloudflare Tunnel** (`cloudflared`) atau **WireGuard VPN** untuk mengakses dashboard cabang dari jarak jauh tanpa mengekspos port lokal ke internet publik.

---

## Konfigurasi Environment (`.env`)

```env
CLOUD_SYNC_ENABLED=true
CLOUD_ENDPOINT_URL=https://cloud.billingtimer.example.com
CLOUD_API_KEY=your-site-cloud-api-key
```
