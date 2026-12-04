$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot 'frontend')
if (-not (Test-Path '.env')) { Copy-Item '.env.example' '.env'; Write-Host 'Edit frontend/.env to configure Firebase and HTTPS API before releasing.' }
Write-Host 'Installing frontend dependencies (requires internet)...'
npm install
if ($LASTEXITCODE -ne 0) { throw 'Frontend npm install failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
Write-Host 'Android: run npm run mobile:add:android (once), then npm run mobile:android'
Set-Location (Join-Path $PSScriptRoot 'backend')
if (-not (Test-Path '.env')) { Copy-Item '.env.example' '.env'; Write-Host 'Edit backend/.env with your own secrets and database settings.' }
npm install
if ($LASTEXITCODE -ne 0) { throw 'Backend npm install failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' }
Write-Host 'Install complete. Run backend database migrations against a backed-up configured DB.'
