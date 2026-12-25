# Fixes in this build (frontend)

| Problem | Cause | Fix |
|---|---|---|
| Chat stays "unread" after opening it | The app never told the server a chat was read | `Chat.jsx` calls `POST /conversations/:id/read` when a chat opens, when a message arrives while it is open, and when you return to the app. Home refreshes live (`smu:chats-changed`). |
| No notifications | The app never asked for permission or sent its phone token to the server | New `services/push.js` (permission, token → `POST /users/me/devices`, Android channels, tap-to-open). New `components/NotificationHub.jsx` shows an in-app banner for messages that arrive while the app is open and keeps the unread badge correct. |
| Voice / video call buttons only showed a toast | They were placeholders | New `calls/callEngine.js` + `calls/CallOverlay.jsx`: real 1:1 WebRTC calls using the backend's existing call API and socket signalling (ringing, accept/decline, mute, camera, hang up, missed/declined/no-answer). Calls tab buttons use it too. |
| "avatar: Invalid input: expected string, received null" on New chat | The app sent `avatar: null` for people without a photo | `NewChat` now sends only the user id (backend also accepts null). |
| Raw time like `2026-12-14T11:43:12.792Z` in the chat list / call log | The server sends ISO timestamps | Formatted as `10:32`, `Yesterday`, `Mon`, `Dec 14`. |
| Realtime events missed after the phone slept | Second socket was opened while the first was connecting; expired token was never refreshed on reconnect | `services/socket.js` reuses one socket, refreshes the token and reconnects. |
| Typing indicator never showed | Server sends `{typing}`, app read `{on}` | App accepts both. |

## Android project (not part of the zip, you must do these once)
1. Put your Firebase `google-services.json` in `android/app/`.
2. In `android/app/src/main/AndroidManifest.xml` add:
   `<uses-permission android:name="android.permission.RECORD_AUDIO"/>`, `CAMERA`, `MODIFY_AUDIO_SETTINGS`.
3. `npm run mobile:sync:android`, then rebuild the APK. Install it and allow notifications when asked.
4. iOS needs Firebase Messaging added natively so the app receives an FCM token (Android works as is).

## Stay signed in + profile photo (this build)
| Problem | Cause | Fix |
|---|---|---|
| Logged out by itself (phone restart, no signal, app reopened) | `bootstrap()` wiped the tokens on ANY error, including being offline or a server hiccup. A failed token refresh caused by no network also signed the user out. "Remember me" off kept tokens in tab-only `sessionStorage`. | Sign-out now happens only when the server really rejects the session (401 after a refresh attempt), the user taps Log out, or the session is revoked. Offline/timeouts/5xx keep the session and open with the last known profile, then re-check when the network returns. Tokens are always persistent and are mirrored to native storage (`@capacitor/preferences`), so the WebView cache being cleared cannot log the user out. |
| Must log out when the app is uninstalled | - | Uninstall deletes the app's storage (localStorage + native Preferences), so the user is signed out. Do the Android step below so a backup cannot restore the login. |

**Run once:** `npm install` then `npm run mobile:sync:android` (new plugin `@capacitor/preferences`) and rebuild the app.

**Android (so an uninstall really logs out):** in `android/app/src/main/AndroidManifest.xml`, on the `<application ...>` tag set `android:allowBackup="false"` and `android:fullBackupContent="false"` (also add `android:dataExtractionRules="@xml/data_extraction_rules"` pointing to a file that excludes everything, if you use Android 12+ rules). Otherwise Google backup can restore the old login after a reinstall.

## Screens fixed from the screenshots (this build)
| Problem | Cause | Fix |
|---|---|---|
| Story / clip upload: "timeout of 15000ms exceeded" | Every request had a 15 s limit, including uploads | Uploads now allow up to 10 minutes (`UPLOAD_TIMEOUT` in `services/api.js`) |
| Publish Clip: "That file is too large" | Server accepted only 50 MB for everything, and a phone video is often bigger | Videos can be up to 200 MB (see backend). The app also checks the size first and tells you the size and the limit |
| Reels (Daily Smiles): black screen + "Tap play to start this video" | The video link had expired or the file was missing, and nothing told you | Loading spinner, a "This video couldn't be loaded / Try again" state, and Try again fetches fresh links |
| Switch turned ON stays grey | A light-theme CSS rule overrode the "on" colour | ON is now always blue, in light and dark theme |
| Profile zoom icons were green | Hard-coded green | Now blue; the placeholder is the brand gradient |
| Default profile picture | A plain logo / single letter | Brand-gradient picture with the person's registered-name initials and the Send ME/U logo badge (`services/defaultAvatar.js`), applied to every person/chat that has no photo |
| App icon | Old icon | New glossy mail icon: web/PWA icons replaced; Android + iOS launcher icons in `resources/` |

**App icon on the phone:** `npm run mobile:sync:android` (or `:ios`) now also copies the new launcher icons into the native project automatically (`tools/apply-app-icons.mjs`; `npm run mobile:icons` runs only that step). Uninstall the old app and install the new build to see it; some launchers cache the old icon.

## App icon: no white gaps (this build)
| Problem | Cause | Fix |
|---|---|---|
| White square / gaps around the logo on the web app, desktop shortcut and Android launcher | The icon was a round disc on a white square, and the Android adaptive icon used a white background colour with a shrunken foreground | All icons are now full-bleed: the logo's own blue and orange edge colours run to every corner, the mail glyph stays centred inside the launcher safe zone. Android background colour is deep blue instead of white. Regenerate any time with `python3 tools/build_icons.py` (source: `resources/icon-round-source.png`). |

**To see it:** rebuild the web app and deploy; for Android run `npm run mobile:sync:android` and rebuild the APK, then uninstall the old app (launchers cache icons). For the desktop shortcut, uninstall the installed web app (Chrome: `chrome://apps` > right-click > Remove) and install it again.

## 3-dot menu on posts and reels (this build)
Top-right ⋮ in the photo viewer and the Reels viewer. Your own posts: **Archive / Unarchive, Lock / Unlock, Delete** (with confirmation). Other people's posts: **Report** (reason list). New **Archive** tab on your profile. Locked posts show a small lock badge. Missing media now shows "This reel/photo is no longer available" instead of a broken image or a developer message.

## Reel / post upload "Network Error" (this build)
* Before any file upload the app refreshes the access token if it is about to expire (it lives 15 min). Before, an expired token made the server answer 401 while the video was still being sent; the connection closed and the app only saw "Network Error".
* Upload button now shows progress ("Uploading… 45%"). Files over ~95 MB are refused up front with a clear message (hosting proxies reject ~100 MB bodies). Connection failures say what happened instead of "Network Error".

## Phone contact sync
* New Chat has a **Sync phone contacts** button. The phone's address book is matched against registered numbers / emails on the server (`POST /discover/contacts/match`, nothing is stored) and matches are listed under "Contacts on Send ME/U" with the name saved in the phone.
* **Native app setup (once):** `npm i @capacitor-community/contacts && npx cap sync`, then rebuild. The plugin adds the READ_CONTACTS permission on Android; on iOS add `NSContactsUsageDescription` to Info.plist ("Find friends who already use Send ME/U").
* Chrome on Android (web) uses the browser Contact Picker, where the person chooses which contacts to share. Desktop browsers cannot read contacts.
* Update the Privacy Policy to say contacts are read to find friends and not stored.

## Story video shape + 1-minute limit (this build)
| Problem | Cause | Fix |
|---|---|---|
| Horizontal story video was cropped to a tall frame (Daily > My Story card and the story viewer) | The server returns the editor settings (crop/fit, filter, drawings, music) inside `meta`, but the viewer read `item.transform`, which was always empty, so it fell back to "cover" (crop). The My Story card also forced `cover`. | `api.stories()` now maps `meta` onto each item. Default fit is now "contain": a vertical video stays vertical, a horizontal video sits in the middle with plain black space above and below. The My Story card uses the same fit. (Blurred background removed; the editor's Fill button still crops on purpose.) |
| Videos longer than 1 minute were only rejected by the server after a long upload | No check in the app | The app reads the video length when you pick it and says "Stories can be up to 1 minute". The in-app camera stops by itself at 1:00 and shows a counter. The server still enforces 60 s (`maxVideoSec` in `routes/stories`). |
| Story music did not play for stories loaded from the server | Server sends the music as a URL string, viewer expected `{src,name}` | Mapped in the same step |

## Streak symbols (this build)
Chat streak = real 🔥 emoji with the day count; photo streak = real 📸 emoji with the count (chat list, chat header bar, Streaks screen). The "streak ended" flame is the same 🔥 tinted blue; the photo badge still fades when the streak is about to be lost. Files: `src/streaks/components.jsx`, `src/design.css` (end of file).

## Message ticks (this build)
✓ single = sent (the other person is offline) · ✓✓ double = delivered (they were online when you sent, or came online later) · ✓✓ ORANGE = they have seen it. Seen ticks only show when the other person has read receipts turned on (server rule). File: `src/screens/Chat.jsx` (`Ticks`). The server already tracked sent / delivered / read; the app now shows the orange seen state.

## Camera streak count colour (this build)
The 📸 photo-streak count now uses the brand blue (#2f6bff) instead of sky blue. File: `src/design.css` (`.ph-badge`).

## Feedback round 2 — items 1 to 5 (this build)
| # | Problem | Cause | Fix |
|---|---|---|---|
| 1 | App language did not change | The choice was only saved; nothing in the app read it, every screen had hard-coded English | New `src/i18n/index.js`: `t('Chats')` returns the chosen language (14 languages incl. Arabic/Urdu right-to-left). The screens redraw when the language changes (`App.jsx`). Translated now: bottom tabs, every You-hub menu title, page headers, section headings, privacy choices, profile tabs, list screens. **Text without a translation stays English** — add a row to `ROWS` in `i18n/index.js` and wrap the text in `t(...)` to translate more screens. |
| 2 | "Last seen and online" had no followers option, and the choice never reached the server | The choice lived only in the phone's storage | New option **My followers** (+ Everyone / My contacts / Nobody). Saved to the server (`lastSeenAudience`), loaded again on sign-in. The chat header and contact info now show the real "last seen today at 10:32" (or nothing when hidden) |
| 3 | Lists: no way to add items | The list editor only offered people you already chat with and hid the picker inside the edit sheet | Open a list → **Add people** (search, tick, add), remove with ✕, rename, delete. People you chat with, groups and people you follow can all be added. Making a new list goes straight to the picker |
| 4 | Same number could sign up twice | Server compared the number only as typed. The sign-up form never asked | Form checks as soon as you leave the field ("This phone number already has an account — log in / reset password") and blocks Sign Up. Server refuses every spelling of the number |
| 5 | Profile tab showed only settings | The **You** tab opened the settings page | **You** tab is now the profile: photo, counts, bio, **Highlights**, Posts / Reels / Tagged / Archive. Settings are one tap away (gear icon or the Settings button) at `/profile/settings`. `/timeline/profile` redirects to `/profile` |

**Highlights**: the round strip under the bio. Tap **New**, pick stories from your story archive, name it. On other people's profiles the strip shows only when they have highlights (file `profile/ProfileHighlights.jsx`).
**Not built in this round**: items 6 to 11 of the feedback list.

## Speed + live refresh round (this build)
* **Faster start.** Each screen is its own download (index bundle ~170 kB instead of everything). The app opens immediately from the saved login and checks the server in the background (it used to wait for the server first). Splash is 0.3 s for signed-in users. Libraries and screens are cached by the service worker.
* **Messages not showing after closing the app.** The chat only listened if the socket already existed, never rejoined its room after a reconnect, and never refetched. It now connects its own socket, rejoins on every reconnect, and merges missed messages when the app returns to the foreground. Edited/deleted messages also update live. Socket falls back to long-polling when websockets are blocked.
* **Refresh everywhere.** `smu:resume` (app foreground / network back / socket reconnect) and `smu:data-changed` (server `feed:changed`) make every list refetch quietly, without a loading flash. Reels merge in new clips and preload the next one.
* **Crash recovery.** After an app update, a missing screen file reloads the app once instead of crashing.

## QR scanner, @mentions, More options (this build)
* Scan area is a square like the QR code, with a scan line that moves up and down and turns green when a code is read. The profile opens even if following fails.
* Post, reel and story: type letters to get matching people (photo + username). Typing @ in a caption works too. Names can be dragged onto the photo/video; tapping one opens the profile.
* More options: schedule, turn off commenting, hide like count (both also in the post's 3-dot menu), add to your story, alt text.
* Needs the backend from the same build (migration `20261226000000_post_options`). Scheduled posts are published by the background jobs (`RUN_JOBS=true`).
