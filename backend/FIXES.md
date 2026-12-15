# Fixes in this build (backend)

* **Push notifications never left the server.** `sendPush` only handled Expo tokens, but the mobile app registers native Firebase (FCM) tokens, so every device was silently skipped. `lib/notify.ts` now sends FCM tokens through Firebase Admin (Expo tokens still work), removes dead tokens, and uses a `calls` / `messages` Android channel.
  **You must set `FIREBASE_SERVICE_ACCOUNT_JSON`** (Firebase console → Project settings → Service accounts → Generate key; paste the JSON, or its base64) plus `FIREBASE_PROJECT_ID` on the server. Without it the log shows `FCM push not sent`.
* **Users with the app in the background got no push.** Pushes were skipped for anyone with a live socket ("online"). Now the only people skipped are those who have that exact chat open (`isViewingConversation`).
* **`avatar: Invalid input: expected string, received null`.** `POST /conversations` rejected `null`; `name`, `about`, `avatar` now accept null.
* **Incoming call lost if the app was closed.** On socket connect the server re-sends `call:incoming` for any call still ringing, so tapping the call push shows the ringing screen.
* `PATCH /conversations/read-all` now also marks messages read, so senders see "read" ticks.
* Typing event now carries both `typing` and `on`.
* For calls across mobile networks add a TURN server (`TURN_URLS`, `TURN_SECRET`); STUN alone fails on many carriers.

## Profile picture disappearing (this build)
| Problem | Cause | Fix |
|---|---|---|
| Picture stops loading after an hour or two | Every image link was signed with a 1-2 hour expiry. The app/phone cache kept the old link, which then returned 403. | Profile pictures now use a permanent signed link (`toAvatarUrl` in `lib/storage.ts`), used everywhere an avatar is returned. The key changes on each upload, so links are cached for a year. |
| Picture gone after a redeploy / server restart | `Dockerfile` never set `UPLOAD_DIR`, so uploads went to the container's temporary disk, wiped on every deploy, while the database still pointed at the file. | `UPLOAD_DIR=/data/uploads` + `VOLUME /data` in the Dockerfile, and a startup warning when `STORAGE_DRIVER=local` in production. **You must mount a persistent disk at `/data`, or set `STORAGE_DRIVER=s3` (+ `S3_*`).** Pictures uploaded before this fix and already wiped cannot be recovered; users need to upload them once more. |

## Video uploads (this build)
- New setting `MAX_VIDEO_UPLOAD_MB` (default **200**). Video routes (channel clips, stories, posts, chat media, memories) use it; photos and avatars still use `MAX_UPLOAD_MB` (50). The "too large" message now states both limits.
- Video compression may run up to 7 minutes before falling back to storing the original.
- If you run behind nginx / a load balancer, raise its body limit as well, e.g. nginx `client_max_body_size 250m;` and a long `proxy_read_timeout`, otherwise it rejects big uploads before they reach the app.
