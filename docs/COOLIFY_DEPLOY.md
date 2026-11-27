# Panduan Deploy di Coolify (1-URL / 1-Port Seperti Signage)

Project ini menggunakan [docker-compose.coolify.yml](file:///c:/Users/Grandia/Documents/PROJECT/Android%20Timer/docker-compose.coolify.yml) dengan pola **1-URL / 1-Port** (`gateway` Nginx di port `80`), sehingga Anda hanya butuh **1 domain** di Coolify dan **tidak perlu** membuka port MQTT `1883` di firewall.

---

## Langkah-langkah Deploy di Coolify

1. **Push ke GitHub**: Pastikan seluruh source code sudah di-push ke repository GitHub Anda.
2. **Buat Resource Baru di Coolify**:
   - Pilih Project -> Environment -> **+ New** -> **Repository (GitHub)**.
   - **Build Pack**: **Docker Compose**.
   - **Docker Compose Location**: `/docker-compose.coolify.yml`.
3. **Atur 1 Domain Saja di Coolify**:
   - Cari service **`gateway`**, lalu isi domain Anda (misal: `https://billing.domainanda.com`, port `80`).
   - Service lain (`postgres`, `mosquitto`, `backend`, `dashboard`) **tidak perlu** diberi domain publik.
4. **Isi Environment Variables di Coolify**:
   ```env
   POSTGRES_PASSWORD=password-postgres-kuat-minimal-16-karakter
   JWT_SECRET=hex-random-minimal-64-karakter
   JWT_REFRESH_SECRET=hex-random-berbeda-minimal-64-karakter
   MQTT_USERNAME=server
   MQTT_PASSWORD=password-mqtt-kuat
   CORS_ORIGIN=https://billing.domainanda.com
   ```
5. **Deploy**: Klik **Deploy**. Coolify akan otomatis:
   - Menyalakan PostgreSQL 16 + volume persisten.
   - Menyalakan `backend` dan menjalankan `npx prisma migrate deploy`.
   - Mem-build dan menyalakan `dashboard` (same-origin, otomatis memakai domain Anda).
   - Menyalakan `gateway` Nginx yang menyatukan Dashboard (`/`) + REST API (`/api/`) + WebSocket (`/socket.io/`).
6. **Seed Data Awal (Sekali Saja Setelah Deploy Pertama)**:
   Buka **Terminal** container `backend` di Coolify, lalu jalankan:
   ```sh
   npx ts-node prisma/seed.ts
   ```
   *(Default: `admin` / `Admin@123456` dan `cashier1` / `Cashier@123456` — segera ganti password setelah login).*
7. **Hubungkan Android TV Box**:
   Buka aplikasi **Billing Timer Agent** di TV Box, lalu cukup isi **1 URL**:
   - **Alamat Server (URL)**: `https://billing.domainanda.com`
   - **Nama TV / Device**: misal `TV-01`
   - **Site Code**: `MAIN`
   - Klik **Simpan & Hubungkan**, lalu approve kode pairing dari Dashboard!
