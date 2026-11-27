<#
.SYNOPSIS
    Restore PostgreSQL database from a .sql or .zip backup file.
#>

param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile
)

$ErrorActionPreference = "Stop"

if (!(Test-Path $BackupFile)) {
    throw "Backup file not found: $BackupFile"
}

Write-Host "Stopping backend container before restore..." -ForegroundColor Yellow
docker stop billing_backend | Out-Null

try {
    $sqlPath = $BackupFile
    $tempDir = $null

    if ($BackupFile.EndsWith(".zip")) {
        $tempDir = Join-Path $env:TEMP "bt_restore_$(Get-Date -Format 'yyyyMMddHHmmss')"
        Expand-Archive -Path $BackupFile -DestinationPath $tempDir -Force
        $sqlFile = Get-ChildItem -Path $tempDir -Filter "*.sql" | Select-Object -First 1
        if (!$sqlFile) { throw "No .sql file found inside $BackupFile" }
        $sqlPath = $sqlFile.FullName
    }

    Write-Host "Restoring database from $sqlPath ..."
    Get-Content $sqlPath -Raw | docker exec -i billing_postgres psql -U billing_user -d billing_timer_db

    if ($LASTEXITCODE -ne 0) {
        throw "psql restore failed with exit code $LASTEXITCODE"
    }

    Write-Host "[OK] Database restored successfully!" -ForegroundColor Green
}
finally {
    if ($tempDir -and (Test-Path $tempDir)) {
        Remove-Item $tempDir -Recurse -Force
    }
    Write-Host "Starting backend container..." -ForegroundColor Yellow
    docker start billing_backend | Out-Null
}
