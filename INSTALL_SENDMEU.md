# SEND ME/U — FINAL ALL-IN-ONE INSTALLATION & RELEASE GUIDE

**Consolidated 8 December 2026**  
**Project:** `C:\Users\mrdgs\Downloads\Send ME_U`  
**Inputs merged:** `INSTALL_SENDMEU_ALL_IN_ONE.md`, `INSTALL_HELP_FEEDBACK.md`, `INSTALL_PROFILE_REELS.md`, and `INSTALL_AND_RELEASE_REVIEW.md`. The first file already consolidates nine earlier installation guides.

> **Important:** This is ONE INSTALLATION DOCUMENT, **not** an executable installer and **not** a single source-code patch. It does not contain replacement React/Node files. It does not prove all historical patches have been correctly merged into your current source tree. Do not copy all older patch ZIPs over the same files—several overwrite each other.

## Start here — use the final project, not all historical patches

1. **Back up** the current `frontend/`, `backend/` and PostgreSQL database. Confirm the active database before running Prisma commands.
2. Check that the **latest final working project** already includes features you tested. If it does, **do not reapply historical patch ZIPs**. If a feature is missing, merge only the relevant patch after reviewing conflicting source files and migration requirements.
3. The final intended experiences are: blue **3-second chat multi-selection** and top actions toolbar (not the old dropdown); four Daily channels with 3D icons; Daily Channel Reels and distinct Timeline/Profile Reels; Story management; login Terms consent; native status-bar theme updates; Help & Feedback; and development-only legal review library.
4. **Required migration dependencies:** channel clips before channel engagement; each additional story/terms/chat/support migration only if its migration folder actually exists and has not been applied. A latest legal review patch **does not** require a new database migration. Always run `npx prisma migrate status` and use `migrate deploy` only against the intended, backed-up database.
5. **Review before production:** all 23 supplemental documents remain unapproved working drafts. The current Terms/Privacy are also drafts. Do not publish them as final policies, require new consent to them, or expose the draft library in production.

## Three-terminal reference and final local verification

| Terminal | Location | Use |
|---|---|---|
| **1 — VS Code Frontend PowerShell** | `C:\Users\mrdgs\Downloads\Send ME_U\frontend` | Build Vite, run web, sync Capacitor |
| **2 — VS Code Backend PowerShell** | `C:\Users\mrdgs\Downloads\Send ME_U\backend` | Prisma migrations, backend build, run API |
| **3 — Android Studio PowerShell** | `C:\Users\mrdgs\Downloads\Send ME_U\frontend\android` | Build APK, ADB installation |

### Terminal 2 — Backend (database backup first)

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\backend'
npx prisma migrate status
if ($LASTEXITCODE -ne 0) { throw 'Migration status failed' }
# Run only if unapplied migrations are expected, reviewed and backed up:
npx prisma migrate deploy
if ($LASTEXITCODE -ne 0) { throw 'Migration deploy failed' }
npx prisma generate
if ($LASTEXITCODE -ne 0) { throw 'Prisma client generation failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' }
npm run dev
```

### Terminal 1 — Frontend

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\frontend'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
npm run dev
```

Test web before building Android. Stop Vite if needed, then sync:

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\frontend'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw 'Android sync failed' }
```

### Terminal 3 — Android Studio (Vivo)

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
cd 'C:\Users\mrdgs\Downloads\Send ME_U\frontend\android'
.\gradlew.bat assembleDebug
if ($LASTEXITCODE -ne 0) { throw 'Android build failed' }
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
# Continue only after the device is listed as 'device', not 'unauthorized'.
& $adb install -r '.\app\build\outputs\apk\debug\app-debug.apk'
if ($LASTEXITCODE -ne 0) { throw 'APK installation failed' }
# Only for local USB backend on http://localhost:5000:
& $adb reverse tcp:5000 tcp:5000
& $adb reverse --list
```

**Hosted Render HTTPS API:** Use your real production API URL in `VITE_API_BASE_URL` and `VITE_SOCKET_URL`, rebuild the frontend, and omit `adb reverse`. Do not put secrets in `VITE_` values. `PUBLIC_URL` must be the deployed backend base URL (not localhost). Use durable storage; Render's ephemeral disk cannot be relied on for uploaded Reels and Stories.

## Patch relationships and newest precedence

| Area | Latest intended source / note | Avoid |
|---|---|---|
| Chats | `INSTALL_CHAT_SELECTION.md` documented in legacy guide | Reintroducing obsolete chat-dropdown patch |
| Channel video feed | `INSTALL_REELS.md`, after Channel Clips migrations | Overwriting newer `api.js`, `styles.css`, `schema.prisma` |
| Timeline/Profile Reels | **`INSTALL_PROFILE_REELS.md`** | Mistaking it for Daily Channel Reels |
| Help & Feedback | **`INSTALL_HELP_FEEDBACK.md`** | Restoring older `YouPages.jsx` |
| Legal review + production credential checks | **`INSTALL_AND_RELEASE_REVIEW.md`** (newest review) | Publishing unapproved working drafts |
| Previously installed legal terms consent, story management and status bar | Legacy all-in-one guide | Reapplying older copies over latest source |

**Conflict hotspots:** `frontend/src/profile/YouPages.jsx`, `frontend/src/profile/registry.js`, `frontend/src/design.css`, `frontend/src/services/api.js`, `frontend/src/screens/Daily.jsx`, `frontend/src/screens/Home.jsx`, `frontend/src/chat/ChatActions.jsx`, `backend/src/app.ts`, `backend/src/modules/misc.ts`, `backend/src/config/env.ts`, and `backend/prisma/schema.prisma` can be affected by more than one feature patch. A file copy is not a source merge.

## Final acceptance tests

- Login: Terms unchecked initially; password, Google and Phone flows; policy pages; verify no secrets in browser logs.
- Chats: 3-second long press selects blue rows, top Pin/Delete/Mute/Archive/Lock/Unlock toolbar, Private Space PIN and ownership; normal tap opens chat.
- Stories: no blank screen after publication, own-story delete/archive, Hidden People and Close Friends enforced server-side.
- Daily: four channels (Daily Smiles, Hiring, Classical Dance, Singing); vertical Channel Reels with muted autoplay, swipe and Add Clip.
- Timeline/Profile Reels: valid video URLs, thumbnails, vertical swipe, like/comment/share/save; test at least two videos and a second user's profile.
- Help & Feedback: support requests persist after refresh; user A cannot view user B's tickets; staff-only ticket APIs; verify deletion and export descriptions.
- Settings: light/dark/system status bar icons visible on real Android; iOS needs an actual Xcode/iPhone test.
- Hosted API: Firebase Admin credentials, database migrations, websocket reconnect, background jobs, media durability and storage byte-range support verified.

---

# Detailed consolidated source instructions

The following sections retain the **full instructional content** of the four user-supplied guides for traceability. Their historical copy/build commands are **alternatives for installing that particular patch** and should not be repeated after the project is fully merged. Use the unified build sequence above for the final combined project. Where instructions overlap, prefer the newer patch for the feature it owns, and review overlapping files manually.


---

## Appendix A — Original all-in-one (nine earlier guides)

# Send ME/U — All-in-One Installation and Vivo Testing Guide

**Compiled 3 December 2026 from the nine installation notes you supplied.**

This is **one consolidated installation instruction file**, not a single-click executable and **not** a source-code patch. You still need the corresponding patch ZIPs (or an already merged, working project) to install features. The earlier patches contain complete copies of some files; blindly applying all of them can silently undo newer changes.

## 1. Project and terminals

Project root: `C:\Users\mrdgs\Downloads\Send ME_U`

- **Terminal 1 — VS Code Frontend PowerShell:** `...\Send ME_U\frontend`
- **Terminal 2 — VS Code Backend PowerShell:** `...\Send ME_U\backend`
- **Terminal 3 — Android Studio PowerShell:** `...\Send ME_U\frontend\android`

Local API: `http://localhost:5000/api/v1`. The Vivo can reach that local API only when the backend is running and `adb reverse tcp:5000 tcp:5000` is active over an authorized USB connection. For standalone APKs away from your laptop, deploy the API over HTTPS and rebuild the frontend with the hosted URL.

## 2. IMPORTANT: don't overwrite newer features with older patches

If your current source **already contains** Terms consent, Channel Reels, Story management, status-bar theme syncing and the new **blue chat selection toolbar**, skip reapplying those older ZIPs. Back up the project before any replacements.

The intended feature dependencies and progression are:

| Order | Patch/guide | Purpose | Caution |
|---|---|---|---|
| 1 | `INSTALL_CHANNEL_CLIPS.md` | Channel video model/routes/base UI | Apply its migration before engagement |
| 2 | Four Channels Update (previously supplied ZIP; no separate guide in these nine files) | Keep Daily Smiles, Hiring, Classical Dance, Singing | Seed/visibility must be compatible with current DB |
| 3 | `INSTALL.txt` | Glossy/3D channel icons | Its `Daily.jsx` may replace newer channel navigation—merge rather than overwrite |
| 4 | `INSTALL_REELS.md` | Vertical autoplay/swipe, likes/comments | Its `api.js`, `styles.css`, `misc.ts`, `schema.prisma` overlap other features |
| 5 | `INSTALL_STORY_MANAGEMENT.md` | Story menu, archive/privacy, post-publish blank fix | Its `api.js`/`styles.css` overlap Reels |
| 6 | `INSTALL_TERMS_CONSENT.md` | Terms/Privacy pages, login acceptance, database record | Its auth/api files must retain later fixes |
| 7 | `INSTALL_STATUSBAR_THEME.md` | Native status-bar icons follow theme | Keep existing theme store/app initialization |
| 8 | `INSTALL_CHAT_ACTIONS.md` | Foundation for chat archive/lock/delete | Superseded UI behavior; don't restore old dropdown |
| 9 | `INSTALL.md` | Legacy 3-second long-press dropdown fix | **Superseded by the next selection-toolbar patch** |
| 10 | `INSTALL_CHAT_SELECTION.md` | **Final desired UI:** blue selected chats, top Pin/Delete/Mute/Archive/Lock/Unlock toolbar | Use this over old dropdown-based Home/ChatActions files |

**Critical conflicts:** `frontend/src/services/api.js`, `frontend/src/styles.css`, `frontend/src/screens/Daily.jsx`, `frontend/src/screens/Home.jsx`, `frontend/src/chat/ChatActions.jsx`, `backend/prisma/schema.prisma`, and `backend/src/modules/misc.ts` are touched by multiple patches. A ZIP overlay **does not merge JavaScript or Prisma definitions**; later copies overwrite earlier ones. If you need to install several older patches on a fresh checkout, their changes must be integrated and tested together first, rather than copying every ZIP in order.

The **latest intended chat selection behavior** is: hold a chat **3 seconds** → blue selection + toolbar; tap other chats to select; exit using back arrow. Locked Chats shows Unlock. Do not install `INSTALL.md` after `INSTALL_CHAT_SELECTION.md` because it restores an older dropdown flow.

## 3. Backup and check current project

1. Close running development servers before applying files or migrations.
2. Make a copy of the project folders and a PostgreSQL backup; do not copy secrets or `node_modules` into shared ZIPs.
3. Check existing migration state before deploying anything:

```powershell
cd "C:\Users\mrdgs\Downloads\Send ME_U\backend"
npx prisma migrate status
```

Ensure `DATABASE_URL` points to the expected database. For a database backup, use your installed PostgreSQL `pg_dump` with your own connection parameters; store backups privately. **Never use `prisma migrate reset` or `prisma db push` as a shortcut against an existing database containing user data.**

Check the following source files contain the *combined* current features before going further:

- `frontend/src/screens/Daily.jsx`, `frontend/src/screens/ChannelClips.jsx`
- `frontend/src/screens/Stories.jsx`, `frontend/src/stories/Editor.jsx`
- `frontend/src/screens/Home.jsx`, `frontend/src/chat/ChatActions.jsx`, `frontend/src/screens/PrivateSpace.jsx`
- `frontend/src/screens/Auth.jsx`, `frontend/src/App.jsx`, `frontend/src/services/api.js`
- `frontend/src/services/statusBarTheme.js`, `frontend/src/store/index.js`
- `backend/src/modules/chat.ts`, `backend/src/modules/misc.ts`, `backend/src/modules/stories.ts`, `backend/src/modules/auth.ts`
- `backend/prisma/schema.prisma`, `backend/prisma/migrations/`

**This consolidated guide cannot certify that the project contains those merged changes.** The user-provided materials were installation notes, not a current complete final source tree.

## 4. Applying a *single compatible* patch (only if not installed)

Extract that patch ZIP into Downloads, where its root has `frontend/` and/or `backend/`. After backing up, the following copies **only that patch's files** and explicitly asks before replacing each file:

```powershell
$project = 'C:\Users\mrdgs\Downloads\Send ME_U'
$patch = "$env:USERPROFILE\Downloads\PUT_EXTRACTED_PATCH_FOLDER_HERE"
if (-not (Test-Path $patch)) { throw "Patch folder not found: $patch" }
foreach ($part in @('frontend','backend')) {
  $source = Join-Path $patch $part
  if (-not (Test-Path $source)) { continue }
  Get-ChildItem $source -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($source.Length + 1)
    $target = Join-Path (Join-Path $project $part) $relative
    New-Item -ItemType Directory -Path (Split-Path $target) -Force | Out-Null
    if (Test-Path $target) {
      $choice = Read-Host "Replace existing $part/$relative ? Type YES to replace"
      if ($choice -ne 'YES') { return }
    }
    Copy-Item -LiteralPath $_.FullName -Destination $target -Force
  }
}
```

**Do not run that copier against all historical ZIPs.** Review overlapping files first. A source ZIP is needed; a standalone `INSTALL_*.md` is only documentation.

## 5. Database migrations and backend build — Terminal 2

The supplied patch instructions mention these migration families:

- Channel clips: `20261201000000_channel_clips`.
- Reels engagement: `20261203010000_channel_clip_engagement` (after Channel Clips).
- Story management: its migration is included with its patch; inspect the actual directory.
- Terms acceptance: its migration is included with its patch; inspect the actual directory.
- Chat user deletion: `20261203030000_chat_cleared_for_user` (selection patch).

**Never recreate or skip migrations on the basis of this list alone.** Run `migrate status`, review all migration folders and the consolidated `schema.prisma`, and deploy only after backing up.

```powershell
cd "C:\Users\mrdgs\Downloads\Send ME_U\backend"

npx prisma migrate status
if ($LASTEXITCODE -ne 0) { throw 'Migration status failed: inspect DB configuration' }

npx prisma migrate deploy
if ($LASTEXITCODE -ne 0) { throw 'Migration failed. Do not continue.' }

npx prisma generate
if ($LASTEXITCODE -ne 0) { throw 'Prisma client generation failed' }

npm run build
if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' }

npm run dev
```

Keep this terminal running on port `5000`. Run `npm run seed` **only** if the current channel seed is explicitly designed to be idempotent and you have verified that it preserves the four selected channels and existing clips. Older seeds may create extra channels or overwrite newer defaults.

## 6. Frontend build and web tests — Terminal 1

```powershell
cd "C:\Users\mrdgs\Downloads\Send ME_U\frontend"

npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }

npm run dev
```

Test web before building Android:

- **Login:** Terms unchecked initially; links `/terms` and `/privacy` work; email, Google and Phone login require consent. The more recent UI may have removed **Remember me**, which the older Terms guide still mentions.
- **Daily:** four channels Daily Smiles, Hiring, Classical Dance, Singing; correct icons.
- **Channel Reels:** Add Clip, autoplay muted, swipe vertically between at least two clips, like/comment/share.
- **Stories:** three-dot options, archive/delete/hidden users/close friends and no blank screen after publishing.
- **Chats:** hold three seconds → blue row(s) and Pin/Delete/Mute/Archive/Lock toolbar; normal taps still open chats; Private Space shows Unlock.
- **Theme:** status-bar icon contrast follows light/dark/system on actual devices (web cannot verify native icons).

If your web page is blank, open browser DevTools → Console and fix the first runtime error before building the APK.

## 7. Sync Android — Terminal 1

When web tests pass, stop Vite with `Ctrl+C` if you want the same terminal, then:

```powershell
cd "C:\Users\mrdgs\Downloads\Send ME_U\frontend"

npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }

npx cap sync android
if ($LASTEXITCODE -ne 0) { throw 'Android sync failed' }
```

For USB testing with local backend, check that `frontend/.env` resolves API and Socket URL to `http://localhost:5000/api/v1` and `http://localhost:5000`. Any `.env` changes require a new frontend build and sync. Your current Capacitor manifest must permit local HTTP during development; switch to HTTPS for release.

## 8. Build and install Vivo APK — Terminal 3

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"

cd "C:\Users\mrdgs\Downloads\Send ME_U\frontend\android"

.\gradlew.bat assembleDebug
if ($LASTEXITCODE -ne 0) { throw 'Android APK build failed' }

$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
# Check that your Vivo is listed as 'device' rather than 'unauthorized'.

& $adb install -r '.\app\build\outputs\apk\debug\app-debug.apk'
if ($LASTEXITCODE -ne 0) { throw 'APK installation failed' }

& $adb reverse tcp:5000 tcp:5000
if ($LASTEXITCODE -ne 0) { throw 'ADB reverse failed' }

& $adb reverse --list
```

The debug APK is at `frontend\android\app\build\outputs\apk\debug\app-debug.apk`. The `-r` install updates the app without intentionally clearing its data. Keep USB connected for local `localhost` API access. If the Vivo reports `unauthorized`, unlock it and approve the USB debugging dialog, then rerun `adb devices`.

## 9. If mobile says Network Error

1. Verify Terminal 2 is still serving on `5000`.
2. In Terminal 3 run `& $adb devices`, `& $adb reverse tcp:5000 tcp:5000`, `& $adb reverse --list`.
3. From **Vivo Chrome**, visit `http://localhost:5000/`. Even an HTTP `404` from your API proves local connectivity.
4. If phone Chrome connects but Send ME/U fails, inspect its WebView using Windows Chrome `chrome://inspect/#devices`; check failed **request URL/status**, not tokens or credential headers.
5. Confirm native WebView allows local development HTTP, frontend API variable matches the code and backend CORS permits `https://localhost` when appropriate. Do not change Firebase credentials just to address a connection error.

## 10. Production limitations and safety

- Existing legal source documents still have placeholders (effective date, minimum age, appeals, jurisdiction, grievance details). Obtain legal sign-off before release.
- Story archive media may still be accessible through previously shared direct media URLs unless storage enforces private access.
- Channel public uploads need moderation, upload quotas and ownership/copyright controls before wide release.
- The current debug APK and `adb reverse` are **not** a standalone production architecture. Host the backend over HTTPS, configure durable media storage, review auth/privacy and sign a release build.
- All nine uploaded guides describe source changes, but **do not establish that the current project has a conflict-free merged codebase**. Run frontend/backend builds, migrations and device tests before distribution.

---

**Source notes consolidated:** `INSTALL_CHANNEL_CLIPS.md`, `INSTALL_REELS.md`, `INSTALL_STORY_MANAGEMENT.md`, `INSTALL_TERMS_CONSENT.md`, `INSTALL_STATUSBAR_THEME.md`, `INSTALL_CHAT_ACTIONS.md`, `INSTALL.md` (legacy long-press fix), `INSTALL_CHAT_SELECTION.md` (latest toolbar), `INSTALL.txt` (3D channel icons). The Four Channels Update was previously described in chat but is not one of the nine attached guides.

---

## Appendix B — Help & Feedback update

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

---

## Appendix C — Profile Reels update

# Send ME/U — Timeline/Profile Reels playback fix

This is a **partial patch overlay**, not a complete project. Keep the current project and backup your source + PostgreSQL before applying. Apply only the listed files. No database schema migration is needed.

## Included files

| Path | Change |
|---|---|
| frontend/src/components/ProfilePosts.jsx | Fix illegal nested React hook in camera handler; generate client-side reel poster if possible; send poster with upload; supply reel list to viewer |
| frontend/src/profile/ProfileParts.jsx | Use `post.video` as the playable URL, render a video-backed thumbnail when poster absent, implement full-screen vertical swipe reels viewer with mute, autoplay, like/comment/share/save |
| frontend/src/screens/PersonProfile.jsx | Pass that person's list of reels to viewer for swipe navigation |
| frontend/src/services/api.js | Submit optional reel poster to existing multipart post API |
| frontend/src/design.css | Responsive mobile Reels viewer UI and fallback thumbnail styles |
| backend/src/modules/users.ts | Include `src` video URL in post DTO for backwards compatibility with other views |
| backend/src/lib/storage.ts | Support byte-range retrieval from S3-compatible media storage |
| backend/src/app.ts | Serve S3 byte-range responses as HTTP 206 for video playback/seek |

## Apply on Windows — Terminal 1 (idle VS Code PowerShell)

Extract the ZIP to `%USERPROFILE%\Downloads\SendMEU_Profile_Reels_Fix` with `frontend/` and `backend/` folders directly inside it.

```powershell
$project = 'C:\Users\mrdgs\Downloads\Send ME_U'
$patch = "$env:USERPROFILE\Downloads\SendMEU_Profile_Reels_Fix"
foreach ($section in 'frontend', 'backend') {
  $source = Join-Path $patch $section
  if (-not (Test-Path $source)) { throw "Patch folder not found: $source" }
  Get-ChildItem $source -File -Recurse | ForEach-Object {
    $relative = $_.FullName.Substring($source.Length + 1)
    $target = Join-Path (Join-Path $project $section) $relative
    New-Item -ItemType Directory -Force (Split-Path $target) | Out-Null
    Copy-Item $_.FullName $target -Force
    Write-Host "Copied $section/$relative"
  }
}
```

## Terminal 2 — Backend

Stop any running backend first (Ctrl+C):

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\backend'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' }
npm run dev
```

No Prisma migration or `prisma migrate reset` is required for this patch. Keep PostgreSQL running.

## Terminal 1 — Frontend

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\frontend'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
npm run dev
```

In browser: Timeline → Your Profile → Reels → open an uploaded reel. Video should play automatically muted; swipe/scroll to another reel, like/comment/share/save. New reel uploads should have a thumbnail (if the browser can decode a frame), with an automatic video fallback if it cannot. Test a second account's Reels tab too.

## Terminal 1 then Terminal 3 — Vivo

Frontend terminal (stop Vite if needed):

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\frontend'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw 'Android sync failed' }
```

Android Studio PowerShell:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
cd 'C:\Users\mrdgs\Downloads\Send ME_U\frontend\android'
.\gradlew.bat assembleDebug
if ($LASTEXITCODE -ne 0) { throw 'Android build failed' }
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
# Proceed only if the device is authorised.
& $adb install -r '.\app\build\outputs\apk\debug\app-debug.apk'
if ($LASTEXITCODE -ne 0) { throw 'APK install failed' }
& $adb reverse tcp:5000 tcp:5000  # only if using the local HTTP backend
```

## Remaining deployment considerations

- **Previously uploaded reels on Render with `STORAGE_DRIVER=local`** may be missing from ephemeral storage. This patch cannot restore deleted video bytes. Set up durable S3-compatible storage before additional production uploads, then upload affected videos again.
- `PUBLIC_URL` must point to your actual publicly reachable HTTPS backend, not `localhost`, for website and phone media access. Signed links expire and must be refreshed by refetching posts.
- The server generates posters and H.264 MP4 videos only when FFmpeg is installed; the frontend creates a JPEG poster for new uploads as an additional fallback. Ensure FFmpeg is installed in the production runtime for consistent encoding.
- Inspect a failing video URL in Chrome DevTools → Network: 403 (signed URL expired), 404 (media missing), 206 (valid byte range), 200 with unsupported encoding, mixed-content errors, or inaccessible `localhost` each need different fixes.
- Syntax/transpilation checked for changed source files. Full Vite/Node builds and real database/Android tests require your local project; do not deploy to production until those checks pass.

---

## Appendix D — Latest legal/source release review

# Send ME/U — Final source audit and legal review integration

## Scope / status

This patch is based on the **latest** `SendMEU_Final_Frontend.zip`, `SendMEU_Final_Backend.zip`, and the supplied `SENDME_23_Individual_Legal_Documents(2).zip`.

**This is not a certification that the application is release-ready.** The uploaded documents are all *Version 0.1 working drafts* with unconfirmed effective dates and unverified placeholders. No document is published as a final policy, and no consent requirement/version is silently changed.

## Files updated

- `frontend/src/profile/YouPages.jsx` — adds a development-only searchable reviewer library under Settings; integrates it with Help & Feedback; safely handles a protected, unavailable-in-production review page.
- `frontend/src/profile/registry.js` — shows the reviewer entry in Help & Feedback only for development builds, and registers its internal page.
- `frontend/src/legal/reviewDocuments.js` — a NEW development-review data module with the extracted text of all 23 uploaded DOCX drafts (original paragraphs preserved); imported lazily from the development-only page.
- `frontend/src/design.css` — review-library responsive styles.
- `backend/src/config/env.ts` — production fails closed if it still uses the development OTP pepper or default admin password, on top of existing JWT/example-secret checks. Local development defaults are unchanged.

No Prisma migrations or database schema changes were needed for these updates.

## Development-only review entry

After applying the patch and running Vite **development** (`npm run dev`):

- `You → Settings → Legal & Support → Legal documents (review drafts)`
- or `You → Help & Feedback → Policies & about → Legal document review (23 drafts)`.

Open the list, search by title/topic and select a document to inspect its source text.

**The review page is intentionally disabled in production**. The production app continues to use its **existing** `/terms` and `/privacy` pages and previously configured consent version `2026-11-23-draft`. Those are themselves unfinished drafts and must be approved or replaced before production release. A frontend hide is not authorization; do not ship confidential draft text to a public site. Confirm the production bundle does not contain the `reviewDocuments` text before deployment.

## Install with an existing Send ME/U project

1. Back up both source folders and your PostgreSQL database. Ensure you are merging with the same source revision used for this ZIP. Do **not** replace entire folders.
2. Extract `SendMEU_Final_Review_Patch.zip` to `C:\Users\mrdgs\Downloads\SendMEU_Final_Review_Patch` so the extracted folder contains `frontend/` and `backend/`.
3. Use an **idle VS Code PowerShell** terminal to merge only the five changed/new files:

```powershell
$project = 'C:\Users\mrdgs\Downloads\Send ME_U'
$patch = "$env:USERPROFILE\Downloads\SendMEU_Final_Review_Patch"
foreach ($section in @('frontend', 'backend')) {
  $source = Join-Path $patch $section
  Get-ChildItem $source -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($source.Length + 1)
    $dest = Join-Path (Join-Path $project $section) $relative
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item $_.FullName $dest -Force
    Write-Host "Updated $section/$relative"
  }
}
```

4. In **Terminal 1 — Frontend PowerShell**:

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\frontend'
npm ci
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
npm run dev
```

5. In **Terminal 2 — Backend PowerShell**, stop existing backend with Ctrl+C and run:

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\backend'
npm ci
npx prisma generate
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' }
npm run dev
```

**No migration for this particular patch**. Do not run `prisma migrate reset` or overwrite existing database records.

6. Once web tests pass, to test Android on your Vivo, from **Terminal 1** (stop Vite if needed):

```powershell
npm run build
npx cap sync android
```

In **Terminal 3 — Android Studio PowerShell**:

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
# Only for local backend HTTP testing over USB:
& $adb reverse tcp:5000 tcp:5000
```

## Additional release blockers identified by source review (not changed automatically)

**P0 — Must resolve before public release**

1. **Legal**: All 23 supplemental documents are unapproved drafts. Existing `/terms` and `/privacy` pages also display policy placeholders. Complete effective date, age/consent rules, appeals/grievance details, retention, verified encryption/storage claims, payment terms, vendors and jurisdictions; obtain legal approval. Only then update `frontend/src/legal/termsContent.js`, `privacyContent.js`, and `backend/src/modules/auth.ts` policy version together. Existing accounts may require re-consent. Never pretend the draft is approved.
2. **Production credentials**: Set fresh `JWT_ACCESS_SECRET`, `OTP_PEPPER` (16+ random characters) and `ADMIN_PASSWORD` (12+ characters), with secret storage and access controls. Firebase Admin on Render still needs valid server credentials; a Firebase project ID alone is insufficient. Rotate previously exposed credentials.
3. **Media persistence**: Ensure Render uses durable storage (`STORAGE_DRIVER=s3` with verified object storage credentials). Test that Reels and Stories survive redeploy/restart. Reupload files previously lost from local ephemeral storage.
4. **Subscriptions**: The frontend contains subscription plan UI, but earlier code indicated billing preview-only. Verify actual Google Play/Apple purchase, trial, cancellation, refund and backend entitlement handling—or clearly disable payments before release.
5. **Child safety / moderation**: Complete age-gating and parental protections before under-18 accounts, plus user-generated-content moderation, report/block/appeal processes.
6. **Privacy rights**: Verify end-to-end account deletion and full account-data export. `YouPages.jsx`'s current profile/settings export is not a complete copy of chats, media or backend records. Do not advertise it as a full data export.

**P1 — Engineering and operations tests**

- Deploy frontend with production HTTPS API URL and correct Socket.IO URL/CORS/Firebase authorized domains; verify login via password, Google, and phone.
- Apply and audit all existing Prisma migrations in target Render PostgreSQL (with backups); don't reset production DB.
- Check Android native status-bar icons on light/dark/system themes; test iOS using a real Xcode-built app.
- Verify chat lock/unlock, archive, per-user delete, support reports, story privacy, Reels thumbnails, MIME/range streaming, and offline/reconnect behavior.
- Confirm background job scheduling, Redis/socket scaling strategy, and monitoring/alerts.
- Review backend env defaults and remove production-only `localhost` addresses.
- Run dependency vulnerability/security reviews, production smoke tests, and Play/App Store policy checklists.

## Verification scope

This patch was validated by static syntax parsing for the changed JS/JSX/TS files and inspected for correct file paths. No project dependencies or live PostgreSQL/Render/Vivo/iOS environments were available for end-to-end tests. Run the build and tests above before deploying.
