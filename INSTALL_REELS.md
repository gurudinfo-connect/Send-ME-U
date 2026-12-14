# Send ME/U — Daily Channel Reels Patch

This is a patch, not a full project replacement. Source is based on the two ZIPs you uploaded.

## Included files

Frontend:
- `frontend/src/screens/ChannelClips.jsx` — one video per viewport, vertical snap/swipe, muted autoplay, active-only playback, pause/mute, likes/comments/share, existing Add Clip.
- `frontend/src/services/api.js` — clip engagement API methods.
- `frontend/src/styles.css` — dark vertical feed styles, safe-area spacing.

Backend:
- `backend/src/modules/misc.ts` — clip like/comment endpoints and response counts.
- `backend/prisma/schema.prisma` — engagement models and relationships.
- `backend/prisma/migrations/20261203010000_channel_clip_engagement/migration.sql` — tables for likes/comments.

## Important

Back up the current project and PostgreSQL database before replacing files or running migrations. This ZIP includes complete edited files, which should replace the corresponding versions **only if these match your current source**. It does not contain backend secrets or node_modules. The migration is intended to be applied **once**, after the pre-existing channel clips migration has been deployed. Do not use `prisma db push` or `prisma migrate reset` on production data.

## Installation (Windows PowerShell)

Extract ZIP to `%USERPROFILE%\Downloads\SendMEU_Reels_Patch` (it must contain `frontend` and `backend` folders).

Create a backup first, then in a new PowerShell terminal:

```powershell
$project = 'C:\Users\mrdgs\Downloads\Send ME_U'
$patch = "$env:USERPROFILE\Downloads\SendMEU_Reels_Patch"
foreach ($section in @('frontend','backend')) {
  $source = Join-Path $patch $section
  Get-ChildItem $source -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($source.Length + 1)
    $dest = Join-Path (Join-Path $project $section) $relative
    New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
    Copy-Item $_.FullName $dest -Force
    Write-Host "Copied: $section/$relative"
  }
}
```

### Terminal 2 — Backend

Stop your current backend (`Ctrl+C`). Verify your PostgreSQL connection and backup, then:

```powershell
cd 'C:\Users\mrdgs\Downloads\Send ME_U\backend'
npx prisma migrate deploy
if ($LASTEXITCODE -ne 0) { throw 'Migration failed' }
npx prisma generate
if ($LASTEXITCODE -ne 0) { throw 'Prisma generate failed' }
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

Open Daily → Daily Smiles / Hiring / Classical Dance / Singing. The currently visible video should autoplay **muted**; swipe/scroll to the next one. Test Add Clip, like, comment, mute, share and delete (on your own clip). Test on HTTPS mobile browsers, Android WebView, and iOS Safari after building iOS on macOS.

### Android test on Vivo

In terminal 1, stop Vite if necessary and from `frontend`:

```powershell
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw 'Android sync failed' }
```

In terminal 3 (Android Studio PowerShell):

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
cd 'C:\Users\mrdgs\Downloads\Send ME_U\frontend\android'
.\gradlew.bat assembleDebug
if ($LASTEXITCODE -ne 0) { throw 'APK build failed' }
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
# Only proceed if device status is 'device' (not unauthorized).
& $adb install -r '.\app\build\outputs\apk\debug\app-debug.apk'
if ($LASTEXITCODE -ne 0) { throw 'Install failed' }
& $adb reverse tcp:5000 tcp:5000
```

Keep the backend on `5000` running while using USB-connected local API. For production replace HTTP localhost with your hosted HTTPS endpoint and ensure media URLs work on the phone.

## Functional notes

- Existing uploaded clips and channels are retained. Only one muted clip is auto-played at a time and media outside the feed is paused.
- Browsers can block autoplay; a tap on Play will resume. Mute may need explicit user interaction.
- Likes are one per user per clip; comments are authenticated and capped at 500 characters.
- The server returns like counts, comment counts and the current viewer's liked state.
- Backend file upload/access and moderation must be reviewed before production launch. No follower notification/remix/download features are implemented here.
- This patch was syntax-parsed; full builds and database migration have not run against your Windows project.
