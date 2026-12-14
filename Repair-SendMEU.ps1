param(
  [Parameter(Mandatory=$true)][ValidateSet('frontend','backend')][string]$Project,
  [ValidateSet('Safe','Targeted')][string]$Mode = 'Safe',
  [string]$ProjectPath = ''
)
$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($ProjectPath)) { $ProjectPath = Join-Path (Get-Location) $Project }
$ProjectPath = (Resolve-Path $ProjectPath).Path
if (!(Test-Path (Join-Path $ProjectPath 'package-lock.json'))) { throw 'Missing package-lock.json. Run against the real project folder.' }
if (!(Test-Path (Join-Path $ProjectPath 'package.json'))) { throw 'Missing package.json.' }
$backupDir = Join-Path $ProjectPath ('.security-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
Copy-Item (Join-Path $ProjectPath 'package.json') $backupDir
Copy-Item (Join-Path $ProjectPath 'package-lock.json') $backupDir
Write-Host "Original manifests backed up to $backupDir"
Push-Location $ProjectPath
try {
  function Invoke-Npm([string[]]$NpmArgs) {
    & npm @NpmArgs
    if ($LASTEXITCODE -ne 0) { throw "npm $($NpmArgs -join ' ') failed (exit $LASTEXITCODE)" }
  }
  Invoke-Npm -NpmArgs @('ci','--include=dev')
  Invoke-Npm -NpmArgs @('audit','fix')
  if ($Mode -eq 'Targeted') {
    if ($Project -eq 'frontend') {
      Write-Host 'Upgrading frontend packages identified in the supplied audit report.'
      Write-Host 'WARNING: These are major upgrades; test Firebase auth, phone OTP, routing, Capacitor plugins, and UI.'
      Invoke-Npm -NpmArgs @('install','firebase@^13.5.0','react-router-dom@^7.18.7','zod@^4.6.7')
      Invoke-Npm -NpmArgs @('install','--save-dev','vite@^8.4.2','@vitejs/plugin-react@latest')
      Write-Warning 'Capacitor Firebase plugin is NOT downgraded automatically: audit suggested 5.4.1 (incompatible with Capacitor 8). Check compatibility and replacement separately.'
    } else {
      Write-Host 'Upgrading backend security fixes not requiring automatic Prisma schema migration.'
      Invoke-Npm -NpmArgs @('install','nodemailer@^10.6.7','sharp@^0.35.6','zod@^4.6.7','firebase-admin@^14.6.0')
      Write-Warning 'Prisma NOT upgraded automatically: Prisma 7 requires coordinated changes in schema, config, adapter and generated client. Upgrade prisma and @prisma/client together after migration review.'
    }
    Invoke-Npm -NpmArgs @('audit','fix')
  }
  Write-Host 'Running audit; npm audit may return a nonzero exit code when vulnerabilities remain.'
  & npm audit --json | Out-File -Encoding utf8 (Join-Path $ProjectPath 'security-audit-after.json')
  $auditStatus = $LASTEXITCODE
  & npm audit --omit=dev --json | Out-File -Encoding utf8 (Join-Path $ProjectPath 'security-audit-production-after.json')
  $prodStatus = $LASTEXITCODE
  if ($Project -eq 'backend') {
    Invoke-Npm -NpmArgs @('run','typecheck')
    Invoke-Npm -NpmArgs @('run','build')
  } else {
    Invoke-Npm -NpmArgs @('run','build')
    if (Test-Path (Join-Path $ProjectPath 'tests')) { Invoke-Npm -NpmArgs @('test') }
  }
  Write-Host "Full audit status: $auditStatus; Production audit status: $prodStatus"
  if (($auditStatus -eq 0) -and ($prodStatus -eq 0)) {
    Write-Host 'npm audit reported ZERO vulnerabilities in this install. Review runtime and integration tests before deploying.' -ForegroundColor Green
  } else {
    Write-Warning 'Vulnerabilities remain. Review security-audit-after.json and security-audit-production-after.json. Do not claim zero or deploy blindly.'
  }
} finally { Pop-Location }
