# Windows Installation Guide
# Android Billing Timer Controller

## Prerequisites

1. **Windows 10/11 Pro or Windows Server 2019+**
2. **Docker Desktop** for Windows (with WSL2 backend)
3. **Node.js** 20 LTS (for running migrations)
4. At least 4GB RAM and 10GB free disk space

---

## Step 1: Prepare Directory Structure

Open PowerShell as Administrator and run:

```powershell
# Create directory structure on D drive
New-Item -ItemType Directory -Force -Path D:\BillingTimer\database\postgres_data
New-Item -ItemType Directory -Force -Path D:\BillingTimer\backups\daily
New-Item -ItemType Directory -Force -Path D:\BillingTimer\backups\weekly
New-Item -ItemType Directory -Force -Path D:\BillingTimer\config\mosquitto
New-Item -ItemType Directory -Force -Path D:\BillingTimer\config\nginx
New-Item -ItemType Directory -Force -Path D:\BillingTimer\config\ssl
New-Item -ItemType Directory -Force -Path D:\BillingTimer\logs\backend
New-Item -ItemType Directory -Force -Path D:\BillingTimer\logs\mqtt
New-Item -ItemType Directory -Force -Path D:\BillingTimer\logs\nginx
```

## Step 2: Copy Configuration Files

```powershell
# Copy docker-compose production file
Copy-Item "docker-compose.prod.yml" D:\BillingTimer\docker-compose.yml

# Copy mosquitto config
Copy-Item "config\mosquitto\mosquitto.conf" D:\BillingTimer\config\mosquitto\
Copy-Item "config\mosquitto\acl" D:\BillingTimer\config\mosquitto\
```

## Step 3: Generate Secrets

```powershell
# Generate secure passwords
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
node -e "console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
node -e "console.log('POSTGRES_PASSWORD=' + require('crypto').randomBytes(16).toString('hex'))"
```

## Step 4: Create Environment File

Create `D:\BillingTimer\.env`:

```
POSTGRES_PASSWORD=<your-generated-password>
JWT_SECRET=<your-generated-jwt-secret>
JWT_REFRESH_SECRET=<your-generated-refresh-secret>
MQTT_USERNAME=server
MQTT_PASSWORD=<your-mqtt-password>
CORS_ORIGIN=http://localhost:3001,http://192.168.1.100:3001
```

## Step 5: Setup MQTT Password

```powershell
# Run mosquitto_passwd to create password file
docker run --rm -v D:\BillingTimer\config\mosquitto:/mosquitto/config eclipse-mosquitto:2.0 `
  mosquitto_passwd -c /mosquitto/config/passwd server
# Enter your MQTT_PASSWORD when prompted
```

## Step 6: Start Services

```powershell
cd D:\BillingTimer

# Pull and start all services
docker compose up -d

# Wait for postgres to be healthy
docker compose ps

# Run database migrations (first time only)
docker exec billing_backend npx prisma migrate deploy

# Seed initial data
docker exec billing_backend node -e "require('./dist/prisma/seed')"
```

## Step 7: Configure Windows Firewall

```powershell
# Allow dashboard port from LAN
netsh advfirewall firewall add rule name="BillingTimer Dashboard" dir=in action=allow protocol=TCP localport=80

# Allow MQTT from Android devices (LAN only)
netsh advfirewall firewall add rule name="BillingTimer MQTT" dir=in action=allow protocol=TCP localport=1883

# DO NOT expose PostgreSQL (port 5432) to the network
```

## Step 8: Configure Auto-Start

```powershell
# Create startup script
$script = @"
cd D:\BillingTimer
docker compose up -d
"@
$script | Out-File D:\BillingTimer\start.ps1

# Schedule to run on Windows startup
$action = New-ScheduledTaskAction -Execute "PowerShell.exe" -Argument "-File D:\BillingTimer\start.ps1"
$trigger = New-ScheduledTaskTrigger -AtStartup
Register-ScheduledTask -Action $action -Trigger $trigger -TaskName "BillingTimerAutoStart" -RunLevel Highest
```

## Step 9: Verify Installation

```powershell
# Check all containers are running
docker compose ps

# Test API health
curl http://localhost:3000/api/v1/health

# Test dashboard
Start-Process "http://localhost:3001"

# Check logs
docker compose logs backend --tail=50
```

## Default Credentials

> **WARNING:** Change these immediately after first login!

| Role    | Username  | Password       |
|---------|-----------|----------------|
| Admin   | admin     | Admin@123456   |
| Cashier | cashier1  | Cashier@123456 |

## Backup & Recovery

### Manual Backup

```powershell
# Create manual backup
docker exec billing_postgres pg_dump -U billing_user billing_timer_db | `
  gzip > D:\BillingTimer\backups\daily\manual_$(Get-Date -Format 'yyyyMMdd_HHmmss').sql.gz
```

### Restore from Backup

```powershell
# Stop backend first
docker compose stop backend

# Restore
$backup = "D:\BillingTimer\backups\daily\billing_timer_20240101_120000.sql.gz"
Get-Content $backup | docker exec -i billing_postgres `
  psql -U billing_user billing_timer_db

# Restart
docker compose start backend
```

### Automated Daily Backup

The `postgres_backup` service automatically creates daily backups at midnight in
`D:\BillingTimer\backups\daily\`. Backups older than 7 days are automatically deleted.

## Network Architecture

```
Android TV Box ──MQTT:1883──┐
                             │
Android TV Box ──REST:80────┤
                             │
                      [Nginx :80]
                             │
                    ┌────────┴────────┐
                    │                 │
              [Backend:3000]  [Dashboard:3001]
                    │
              [PostgreSQL:5432] (localhost only)
              [Mosquitto:1883]
```

## Troubleshooting

### Container won't start
```powershell
docker compose logs postgres
docker compose logs backend
```

### Database connection error
```powershell
# Check if postgres is healthy
docker exec billing_postgres pg_isready -U billing_user

# Check environment variables
docker exec billing_backend env | Select-String "DATABASE"
```

### Android can't connect
1. Check Windows Firewall rules
2. Verify MQTT port 1883 is accessible from device
3. Test: `telnet <server-ip> 1883` from Android device
4. Check MQTT authentication in mosquitto.conf
