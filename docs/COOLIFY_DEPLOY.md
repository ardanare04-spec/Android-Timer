# Coolify Deployment Guide

## Architecture
Single domain → Nginx gateway → Backend (NestJS) + Dashboard (Next.js) + PostgreSQL + Mosquitto

```
https://billing.yourdomain.com
│
├── /api/*          → backend:3000  (NestJS REST API)
├── /ws/*           → backend:3000  (Socket.IO WebSocket)
├── /api/docs       → backend:3000  (Swagger UI)
└── /*              → dashboard:3001 (Next.js)
```

---

## Step 1: Coolify Setup

1. Login to Coolify admin panel
2. **New Project** → **New Resource** → **Docker Compose**
3. Set **Git Repository**: `https://github.com/YOUR_USER/Android-Timer`
4. Set **Docker Compose File**: `docker-compose.coolify.yml`
5. Set **Build Pack**: `Docker Compose`

---

## Step 2: Required Environment Variables

> [!IMPORTANT]
> These MUST be set in Coolify's **Environment Variables** tab before first deploy.
> Missing JWT_SECRET and JWT_REFRESH_SECRET are the most common deploy failure cause.

### Generate secure secrets (run this locally):
```bash
# Generate JWT_SECRET
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# Generate JWT_REFRESH_SECRET (run again for a different value)
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# Generate POSTGRES_PASSWORD
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"

# Generate MQTT_PASSWORD
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```

### Set in Coolify Environment Variables tab:

| Variable | Required | Example Value | Description |
|----------|----------|---------------|-------------|
| `JWT_SECRET` | ✅ **YES** | `a1b2c3d4...` (128 hex chars) | JWT signing secret |
| `JWT_REFRESH_SECRET` | ✅ **YES** | `e5f6g7h8...` (128 hex chars) | JWT refresh signing secret |
| `POSTGRES_PASSWORD` | ✅ **YES** | `Str0ng_P@ssw0rd_42` | PostgreSQL password |
| `MQTT_PASSWORD` | ✅ **YES** | `MqttSecure2024!` | Mosquitto broker password |
| `MQTT_USERNAME` | Optional | `server` | Mosquitto username (default: `server`) |
| `CORS_ORIGIN` | Optional | `https://billing.yourdomain.com` | CORS allowed origin (default: `*`) |

> [!CAUTION]
> Never commit these secrets to Git. Only set them in Coolify's UI.

---

## Step 3: Domain Configuration

In Coolify, set domain on the **`gateway`** service only:

- **Service**: `gateway`
- **Domain**: `https://billing.yourdomain.com`
- **Port**: `80`

Leave backend, dashboard, postgres, mosquitto services without public domains (they use internal Docker networking).

---

## Step 4: Deploy

Click **Deploy** in Coolify. First deploy takes ~3-5 minutes (pulls images, builds Docker images).

### What happens automatically:
1. PostgreSQL starts with health check
2. Mosquitto starts with auto-generated passwd file from env vars
3. Backend runs `prisma migrate deploy` then starts NestJS
4. Dashboard builds Next.js standalone
5. Nginx gateway routes traffic

---

## Step 5: Initial Login

Default credentials (auto-created on first start):

| Role | Username | Password |
|------|----------|----------|
| Admin | `admin` | `Admin@1234` |
| Cashier | `cashier1` | `Cashier@1234` |

> [!WARNING]
> **Change these passwords immediately** after first login via Settings → Users!

---

## Troubleshooting

### "JWT_SECRET variable is not set. Defaulting to a blank string"
→ Set `JWT_SECRET` and `JWT_REFRESH_SECRET` in Coolify's Environment Variables tab.

### "failed to compute cache key: failed to calculate checksum of ref ... /app/public: not found"
→ Ensure `dashboard/public/` directory exists in the repository (it now has a `.gitkeep` file).

### "AAPT: error: resource mipmap/ic_launcher not found"
→ Ensure `android/app/src/main/res/mipmap-*/ic_launcher.png` files exist in the repository.

### Backend crash: P1001 (Cannot connect to database)
→ PostgreSQL container may not be ready yet. Check health check status. Backend has `depends_on: postgres: condition: service_healthy`.

### MQTT connection refused
→ Ensure `MQTT_PASSWORD` is set. The entrypoint auto-generates passwd file on start.

---

## Updating the App

Push to `main` branch → Coolify auto-redeploys (if webhook configured).

Or manually: **Coolify Dashboard** → Project → **Redeploy**.

---

## Backup & Recovery

See [BACKUP_RECOVERY.md](./BACKUP_RECOVERY.md) for PostgreSQL backup procedures.

```bash
# Quick backup
docker exec postgres pg_dump -U billing_user billing_timer_db > backup.sql
```
