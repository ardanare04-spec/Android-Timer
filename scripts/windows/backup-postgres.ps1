<#
.SYNOPSIS
    Automated PostgreSQL backup script using pg_dump inside billing_postgres container.
#>

param(
    [string]$BackupRoot = "D:\BillingTimer\backups",
    [switch]$Weekly,
    [int]$DailyRetentionDays = 7,
    [int]$WeeklyRetentionDays = 30
)

$ErrorActionPreference = "Stop"
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$subDir = if ($Weekly) { "weekly" } else { "daily" }
$targetDir = Join-Path $BackupRoot $subDir
$outFile = Join-Path $targetDir "billing_timer_$timestamp.sql"

if (!(Test-Path $targetDir)) {
    New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
}

Write-Host "Creating PostgreSQL backup: $outFile ..."
docker exec billing_postgres pg_dump -U billing_user -d billing_timer_db --clean --if-exists > $outFile

if ($LASTEXITCODE -ne 0) {
    throw "pg_dump failed with exit code $LASTEXITCODE"
}

# Compress to .zip to save space on Windows
$zipFile = "$outFile.zip"
Compress-Archive -Path $outFile -DestinationPath $zipFile -Force
Remove-Item $outFile -Force

Write-Host "[OK] Backup saved: $zipFile" -ForegroundColor Green

# Retention cleanup
$retentionDays = if ($Weekly) { $WeeklyRetentionDays } else { $DailyRetentionDays }
$cutoff = (Get-Date).AddDays(-$retentionDays)
Get-ChildItem -Path $targetDir -Filter "*.zip" | Where-Object { $_.LastWriteTime -lt $cutoff } | Remove-Item -Force
