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
