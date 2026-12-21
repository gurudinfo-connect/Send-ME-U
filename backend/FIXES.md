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

## Post / reel management (this build)
* New columns `posts.archivedAt` and `posts.lockedAt` (migration `20261215000000_post_archive_lock`, applied by `prisma migrate deploy` on deploy).
* `POST|DELETE /posts/:id/archive`, `POST|DELETE /posts/:id/lock` (owner only). `DELETE /posts/:id` now also deletes the files from storage. Report uses the existing `POST /reports` with `targetType: "post"`.
* Archived and locked posts are hidden from everyone but the owner (profile grid, tagged tab, activity feed, likes/comments/save, counts). `GET /users/me/posts?tab=archived` lists my archive.
* **Photos/reels that show as broken are files that were wiped by a redeploy** (`STORAGE_DRIVER=local` on Render). Set `STORAGE_DRIVER=s3` + `S3_*` (Cloudflare R2 / AWS S3 / Backblaze B2) or mount a persistent disk at `UPLOAD_DIR`. Files already wiped cannot be recovered; delete those posts and upload again.

## Upload diagnostics (this build)
* Requests that die mid-upload are logged as `req aborted before the response was sent` (with content-length and bytes received). Look for it in the Render logs right after a failed upload. If there is no line at all, the request never reached the server.
* `requestTimeout` raised from Node's 5 min default to 15 min for slow phone uploads.

## Feedback round 2 — items 2 and 4 (this build)
* **Run once on deploy:** `npx prisma migrate deploy` (new migration `20261216000000_last_seen_audience`) and `npx prisma generate`.
* **Last seen / online audience.** New setting `lastSeenAudience`: `EVERYONE | FOLLOWERS | CONTACTS | NOBODY` (`PUT /users/me/settings`). `NOBODY` also switches the older `showLastSeen` / `showOnlineStatus` off. Enforced in the chat list (`online`, new `lastSeen`), people lists, `presence:get` and the live `presence:update` broadcast (`presenceVisibleTo` in `lib/presence.ts`). FOLLOWERS = people who follow me; CONTACTS = people I have a direct chat with.
* **Same number signing up twice.** Numbers were compared exactly as typed. Now every spelling is compared ("98765 43210", "+91 98765 43210", "919876543210", "098765 43210"), for password sign-up and phone-OTP sign-up (`phoneCandidates` in `modules/common.ts`). The error is `409 account_exists`. New `POST /auth/identifier-available` `{ identifier }` → `{ available }` (limited to 10 per hour per IP) so the sign-up form can warn early. New setting `DEFAULT_COUNTRY_CODE` (default `+91`) for numbers typed without a country code.
* Accounts that already share a number are not merged or removed; only new sign-ups are blocked.

## Speed + live refresh round (this build)
* **Stories feed was slow.** It ran 4 DB queries and a storage check per story, one after another. Audience rules are now decided in memory from data loaded once, and file checks run in parallel.
* **Live updates.** New socket event `feed:changed` is sent to followers when a story is posted/removed and to channel followers when a reel is added. No migration needed.
