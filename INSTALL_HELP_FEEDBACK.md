# Send ME/U Settings and Help & Feedback — Patch

## Changes
- **You → Settings**: groups account/privacy and legal/support links based on the reference screenshot. Existing account, privacy, blocked accounts, account deletion, Terms and Privacy pages are reused, not duplicated. App Permissions explains device settings. The export link is accurately named **Export Profile & Settings**, because the current action does not export all server-held personal data.
- **You → Help & Feedback**: Help Center, in-app Report a Problem, Send Feedback, Privacy/Grievance Request, My Support Requests, existing email support and legal links.
- **Backend support tickets**: per-user authenticated `POST /api/v1/support/tickets` and `GET /api/v1/support/tickets` store submissions in PostgreSQL; users only see their own tickets. Existing MODERATOR/ADMIN users can list tickets using `GET /api/v1/admin/support-tickets?limit=30&offset=0` and update status using `PATCH /api/v1/admin/support-tickets/:id`. There are no staff notifications, ticket replies, or attachment uploads yet; add an operations process before production.
- **Community Guidelines**: summary of manager-provided draft restrictions, expressly marked as not yet legally reviewed.
- **About**: service provider name, app version, policy and help links.

## Important policy status
The manager-provided `02_Terms_of_Service(1).docx` and `03_Privacy_Policy(1).docx` are **version 0.1 working drafts**, with placeholders and warnings not to publish. This patch keeps the existing `/terms` and `/privacy` documents and adds clearly labeled, collapsed manager v0.1 draft sections for local Vite development (`import.meta.env.DEV`) only; they are not displayed in production. It does not alter the user consent version or claim legal approval. Remove the manager drafts from public production routes until legal review approves their publication. Have counsel finalize the policies, verify encryption, retention, age rules, vendors, grievance handling, actual account erasure, and legal dates before publishing. The existing Terms and Privacy pages are also marked as drafts.

## Installing on Windows
1. Back up `C:\Users\mrdgs\Downloads\Send ME_U` and PostgreSQL (port 5433 for your previous local setup). Stop backend before database migration. **Do not copy ZIP folders over your entire project; only replace the included files.**
2. Extract the ZIP to `C:\Users\mrdgs\Downloads\SendMEU_Help_Feedback_Patch`.
3. In VS Code PowerShell run:

```powershell
$project = 'C:\Users\mrdgs\Downloads\Send ME_U'
$patch = "$env:USERPROFILE\Downloads\SendMEU_Help_Feedback_Patch"
foreach ($section in @('frontend', 'backend')) {
  $sourceRoot = Join-Path $patch $section
  Get-ChildItem $sourceRoot -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($sourceRoot.Length + 1)
    $destination = Join-Path (Join-Path $project $section) $relative
    New-Item -ItemType Directory -Force -Path (Split-Path $destination) | Out-Null
    Copy-Item $_.FullName $destination -Force
  }
}
```

4. **Backend terminal** (after database backup; check DATABASE_URL):

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\backend'
npx prisma migrate deploy
if ($LASTEXITCODE -ne 0) { throw 'Prisma migration failed' }
npx prisma generate
if ($LASTEXITCODE -ne 0) { throw 'Prisma client generation failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' }
npm run dev
```

5. **Frontend terminal**:

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\frontend'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
npm run dev
```

6. Check **You → Settings**, **You → Help & Feedback**, **Report a problem**, **Send feedback**, **Privacy & grievance request**, **My Support Requests**. Confirm a submitted support request survives refresh, and another test account cannot read it. Verify Delete account uses the pre-existing backend endpoint. **Important:** this app's existing account deletion flow first anonymizes the user and defers some deletion to background tasks; review it against your finalized policy.

7. Only after browser checks pass, **Frontend terminal**: `npx cap sync android`.
8. **Android Studio terminal**:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
cd 'C:\Users\mrdgs\Downloads\Send ME_U\frontend\android'
.\gradlew.bat assembleDebug
if ($LASTEXITCODE -ne 0) { throw 'Android build failed' }
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
& $adb install -r '.\app\build\outputs\apk\debug\app-debug.apk'
if ($LASTEXITCODE -ne 0) { throw 'APK install failed' }
& $adb reverse tcp:5000 tcp:5000
```

Do not deploy this patch to production without running the migration, applying the required Render environment variables, confirming support-request handling, and completing the legal review.
