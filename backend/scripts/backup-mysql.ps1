<#
.SYNOPSIS
    DGK ESD MySQL verilənlər bazasının avtomatlaşdırılmış ehtiyat nüsxə (backup) skripti.
.EXAMPLE
    .\backup-mysql.ps1 -Server localhost -Port 3306 -Database dgk_esd_db -User root -Password root -OutputDir .\backups -RetentionDays 14
#>
param(
    [string]$Server = "localhost",
    [int]$Port = 3306,
    [string]$Database = "dgk_esd_db",
    [string]$User = "root",
    [string]$Password = "root",
    [string]$OutputDir = "$PSScriptRoot\..\backups",
    [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command mysqldump -ErrorAction SilentlyContinue)) {
    Write-Error "mysqldump tapılmadı. MySQL Client alətlərinin PATH-a əlavə olunduğundan əmin olun (və ya Admin Panel -> Backup ixracından istifadə edin)."
    exit 1
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupFile = Join-Path $OutputDir "${Database}_backup_${timestamp}.sql"

Write-Host "[DGK ESD Backup] Verilənlər bazası ixrac olunur: $backupFile" -ForegroundColor Cyan

$env:MYSQL_PWD = $Password
try {
    & mysqldump `
        --host=$Server `
        --port=$Port `
        --user=$User `
        --single-transaction `
        --routines `
        --triggers `
        --default-character-set=utf8mb4 `
        $Database > $backupFile
}
finally {
    Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
}

if ($LASTEXITCODE -ne 0 -or -not (Test-Path $backupFile)) {
    Write-Error "Backup prosesi uğursuz oldu (exit code: $LASTEXITCODE)."
    exit 1
}

$sizeKb = [math]::Round((Get-Item $backupFile).Length / 1KB, 2)
Write-Host "[DGK ESD Backup] Uğurla tamamlandı ($sizeKb KB)." -ForegroundColor Green

# Cleanup backups older than RetentionDays
$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $OutputDir -Filter "${Database}_backup_*.sql" |
    Where-Object { $_.LastWriteTime -lt $cutoff } |
    ForEach-Object {
        Write-Host "[DGK ESD Backup] Köhnə backup silinir: $($_.Name)" -ForegroundColor Yellow
        Remove-Item $_.FullName -Force
    }
