# API Documentation — Android Billing Timer Controller

Base URL: `http://<server-host>:3000/api/v1`
Swagger UI (development): `http://<server-host>:3000/api/docs`

---

## Authentication

### User Endpoints (Dashboard / Admin / Cashier)
Gunakan Bearer JWT token di header `Authorization: Bearer <accessToken>`.

- `POST /api/v1/auth/login` — Login dengan `username` & `password`, mengembalikan `accessToken`, `refreshToken`, `expiresIn`.
- `POST /api/v1/auth/refresh` — Refresh token rotation (`{ refreshToken }`).
- `POST /api/v1/auth/logout` — Revoke refresh token(s).
- `GET /api/v1/auth/me` — Profil user yang sedang login.
- `POST /api/v1/auth/change-password` — Ganti password user saat ini.

### Device Endpoints (Android Agent)
Gunakan header:
- `X-Device-Id: <device-uuid-in-db>`
- `X-Device-Secret: <secret-returned-at-register>`

---

## Devices

- `POST /api/v1/devices/register` — (Public) Registrasi perangkat Android baru. Mengembalikan `deviceId`, `deviceSecret`, `pairingCode`, `pairingExpiresAt`, `status: "PENDING"`.
- `POST /api/v1/devices/approve-pairing` — (ADMIN, CASHIER) Menyetujui pairing menggunakan `pairingCode` dan opsional `deviceName`.
- `POST /api/v1/devices/heartbeat` — (DeviceAuth) Heartbeat setiap 30 detik.
- `GET /api/v1/devices/me` — (DeviceAuth) Mendapatkan profil perangkat.
- `GET /api/v1/devices/capabilities` — (DeviceAuth) Mendapatkan profil kapabilitas perangkat.
- `POST /api/v1/devices/capabilities` — (DeviceAuth) Melaporkan kapabilitas perangkat (overlay, sleep, boot receiver, device owner, SDK).
- `POST /api/v1/devices/reconnect` — (DeviceAuth) Sinkronisasi ulang setelah jaringan terputus atau Android reboot. Mengembalikan `serverTime` dan `activeSession`.
- `POST /api/v1/devices/events` — (DeviceAuth) Mengirim event perangkat.
- `GET /api/v1/devices` — Daftar seluruh perangkat pada site.
- `GET /api/v1/devices/:id` — Detail perangkat.
- `GET /api/v1/devices/:id/diagnostics` — (ADMIN, CASHIER) Riwayat event dan sesi aktif perangkat.
- `PUT /api/v1/devices/:id/name` — (ADMIN) Mengubah nama perangkat.
- `DELETE /api/v1/devices/:id` — (ADMIN) Menghapus perangkat (ditolak jika ada sesi aktif).

---

## Device Control

- `POST /api/v1/devices/:id/lock` — (CASHIER, ADMIN) Mengunci layar perangkat (`NORMAL` / `BLACK_SCREEN` / `SLEEP`).
- `POST /api/v1/devices/:id/unlock` — (CASHIER, ADMIN) Membuka kunci layar perangkat.
- `PUT /api/v1/devices/:id/lock-mode` — (CASHIER, ADMIN) Mengatur mode kunci default perangkat.
- `GET /api/v1/devices/:id/lock-status` — Status kunci dan kapabilitas overlay/sleep perangkat.

---

## Sessions

- `POST /api/v1/sessions/start` — (CASHIER, ADMIN) Memulai sesi timer. Mendukung `packageId` atau `durationSeconds`, serta `idempotencyKey`.
- `POST /api/v1/sessions/:id/pause` — (CASHIER, ADMIN) Menjeda sesi aktif; server menghitung `remainingSeconds`.
- `POST /api/v1/sessions/:id/resume` — (CASHIER, ADMIN) Melanjutkan sesi yang dijeda; server menghitung `expiresAt` baru.
- `POST /api/v1/sessions/:id/extend` — (CASHIER, ADMIN) Menambah durasi (`additionalSeconds`, min 60, max 86400).
- `POST /api/v1/sessions/:id/stop` — (CASHIER, ADMIN) Mengakhiri sesi secara manual.
- `GET /api/v1/sessions/active` — Daftar sesi `ACTIVE` dan `PAUSED`.
- `GET /api/v1/sessions/history` — Riwayat sesi (`EXPIRED`, `STOPPED`) dengan pagination (`?page=1&limit=20`).
- `GET /api/v1/sessions/:id` — Detail sesi.

---

## Packages, Sites, Users, Audit, System

- `GET/POST/PUT/DELETE /api/v1/packages` & `POST /api/v1/packages/:id/toggle`
- `GET /api/v1/sites` & `GET /api/v1/sites/:id`
- `GET/POST /api/v1/users` & `POST /api/v1/users/:id/toggle`
- `GET /api/v1/audit`
- `GET /api/v1/mqtt/status`
- `GET /api/v1/health`

---

## WebSocket (`/ws`)

Events yang dipancarkan server ke dashboard:
- `session:started`
- `session:paused`
- `session:resumed`
- `session:extended`
- `session:stopped`
- `session:expired`
- `device:approved`
- `device:status`
