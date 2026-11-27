<#
.SYNOPSIS
    Start PostgreSQL & Mosquitto in Docker, run Prisma migrations + seed, and start Backend & Dashboard locally.
#>

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path "$PSScriptRoot\..\..").Path
Set-Location $Root

Write-Host "=== Android Billing Timer Controller - Local Launcher ===" -ForegroundColor Cyan

# 1. Check Docker daemon
docker info --format "{{.ServerVersion}}" | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Docker Desktop belum berjalan. Silakan buka Docker Desktop terlebih dahulu." -ForegroundColor Red
    exit 1
}

# 2. Ensure backend .env exists
$backendEnv = "$Root\backend\.env"
if (!(Test-Path $backendEnv)) {
    @"
NODE_ENV=development
PORT=3000
DATABASE_URL="postgresql://billing_user:billing_password@localhost:5432/billing_timer_db?schema=public"
JWT_SECRET=local-dev-jwt-secret-change-in-production-64-chars-minimum-123456
JWT_EXPIRY=15m
JWT_REFRESH_SECRET=local-dev-refresh-secret-change-in-production-64-chars-123456
JWT_REFRESH_EXPIRY=7d
MQTT_BROKER_URL=mqtt://localhost:1883
MQTT_USERNAME=server
MQTT_PASSWORD=mqtt_password
MQTT_CLIENT_ID=billing-timer-server
CORS_ORIGIN=http://localhost:3001
"@ | Out-File -FilePath $backendEnv -Encoding UTF8
    Write-Host "[OK] Created backend/.env for local dev" -ForegroundColor Green
}

$dashEnv = "$Root\dashboard\.env.local"
if (!(Test-Path $dashEnv)) {
    @"
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL=http://localhost:3000
"@ | Out-File -FilePath $dashEnv -Encoding UTF8
    Write-Host "[OK] Created dashboard/.env.local for local dev" -ForegroundColor Green
}

# 3. Start Postgres & Mosquitto
Write-Host "Starting PostgreSQL & Mosquitto containers..." -ForegroundColor Yellow
docker compose up -d postgres mosquitto

# Create mosquitto password file inside container
Start-Sleep -Seconds 3
docker exec billing_mqtt mosquitto_passwd -b -c /mosquitto/config/passwd server mqtt_password 2>$null
docker restart billing_mqtt | Out-Null

# 4. Run Prisma migrate & seed
Set-Location "$Root\backend"
Write-Host "Running Prisma migrations & seed..." -ForegroundColor Yellow
npx prisma migrate deploy
npx ts-node prisma/seed.ts

# 5. Start Backend & Dashboard in separate PowerShell windows
Write-Host "Starting Backend (port 3000) and Dashboard (port 3001)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\backend'; npm run start:dev"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\dashboard'; npm run dev"

Write-Host ""
Write-Host "Siap! Buka browser ke: http://localhost:3001" -ForegroundColor Cyan
Write-Host "Login Admin   : admin / Admin@123456"
Write-Host "Login Cashier : cashier1 / Cashier@123456"
Write-Host "Swagger API   : http://localhost:3000/api/docs"
