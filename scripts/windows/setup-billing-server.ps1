#Requires -RunAsAdministrator
<#
.SYNOPSIS
    Setup Windows Local Server directory structure, firewall rules, and configs for Android Billing Timer Controller.
#>

param(
    [string]$BaseDir = "D:\BillingTimer",
    [string]$ProjectRoot = (Resolve-Path "$PSScriptRoot\..\..").Path
)

$ErrorActionPreference = "Stop"

Write-Host "=== Android Billing Timer Controller - Windows Server Setup ===" -ForegroundColor Cyan

# 1. Create persistent directories
$dirs = @(
    "$BaseDir\database\postgres_data",
    "$BaseDir\backups\daily",
    "$BaseDir\backups\weekly",
    "$BaseDir\config\mosquitto",
    "$BaseDir\config\nginx",
    "$BaseDir\config\ssl",
    "$BaseDir\logs\backend",
    "$BaseDir\logs\mqtt",
    "$BaseDir\logs\nginx"
)

foreach ($dir in $dirs) {
    if (!(Test-Path $dir)) {
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
        Write-Host "[OK] Created $dir" -ForegroundColor Green
    }
}

# 2. Copy production docker-compose & configs
Copy-Item "$ProjectRoot\docker-compose.prod.yml" "$BaseDir\docker-compose.yml" -Force
Copy-Item "$ProjectRoot\config\mosquitto\mosquitto.conf" "$BaseDir\config\mosquitto\mosquitto.conf" -Force
Copy-Item "$ProjectRoot\config\mosquitto\acl" "$BaseDir\config\mosquitto\acl" -Force
Copy-Item "$ProjectRoot\config\nginx\billing-timer.conf" "$BaseDir\config\nginx\default.conf" -Force
Write-Host "[OK] Copied Docker Compose, Mosquitto, and Nginx configs" -ForegroundColor Green

# 3. Generate .env if not exists
$envFile = "$BaseDir\.env"
if (!(Test-Path $envFile)) {
    Add-Type -AssemblyName System.Web
    $pgPass = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ })
    $mqttPass = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 20 | ForEach-Object { [char]$_ })
    $jwtSecret = -join ((48..57) + (97..102) | Get-Random -Count 64 | ForEach-Object { [char]$_ })
    $jwtRefresh = -join ((48..57) + (97..102) | Get-Random -Count 64 | ForEach-Object { [char]$_ })

    @"
POSTGRES_PASSWORD=$pgPass
JWT_SECRET=$jwtSecret
JWT_REFRESH_SECRET=$jwtRefresh
MQTT_USERNAME=server
MQTT_PASSWORD=$mqttPass
CORS_ORIGIN=http://localhost,http://localhost:3001
"@ | Out-File -FilePath $envFile -Encoding UTF8

    Write-Host "[OK] Generated $envFile with secure random secrets" -ForegroundColor Green
} else {
    Write-Host "[SKIP] $envFile already exists" -ForegroundColor Yellow
}

# 4. Configure Windows Firewall (LAN access only for HTTP/HTTPS/MQTT; PostgreSQL 5432 NEVER exposed)
$rules = @(
    @{ Name = "BillingTimer HTTP"; Port = 80 },
    @{ Name = "BillingTimer HTTPS"; Port = 443 },
    @{ Name = "BillingTimer MQTT"; Port = 1883 }
)

foreach ($r in $rules) {
    $existing = Get-NetFirewallRule -DisplayName $r.Name -ErrorAction SilentlyContinue
    if (!$existing) {
        New-NetFirewallRule -DisplayName $r.Name -Direction Inbound -Action Allow -Protocol TCP -LocalPort $r.Port -Profile Private | Out-Null
        Write-Host "[OK] Firewall rule added: $($r.Name) (TCP $($r.Port), Private)" -ForegroundColor Green
    }
}

Write-Host ""
Write-Host "Setup complete! Next steps:" -ForegroundColor Cyan
Write-Host "1. Generate Mosquitto password file:"
Write-Host "   docker run --rm -v $BaseDir\config\mosquitto:/mosquitto/config eclipse-mosquitto:2.0 mosquitto_passwd -c /mosquitto/config/passwd server"
Write-Host "2. Build images & start stack:"
Write-Host "   cd $BaseDir && docker compose up -d"
