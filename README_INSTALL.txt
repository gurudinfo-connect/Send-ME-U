# Send ME/U — Daily Channels + Reels integration patch

## Important: preserve your current Prisma 7 setup
The uploaded backend ZIP contains package.json referencing Prisma 6.19.3 although your terminal shows you upgraded to Prisma 7.10.1. This patch intentionally DOES NOT replace package.json, package-lock.json, schema.prisma, prisma.config.ts or db.ts. Keep your current working Prisma 7 files.

## Included changes
- Daily: live channel reload, functional Explore search, clear empty state and retry/create actions.
- Channel creation: invalidates channel list cache on success.
- Channel Reels: keeps your existing full-screen scroll-snap video, autoplay on visible clip, swipe up/down, mute, likes, comments, clip uploads. Adds explicit fetch failure/retry, cache invalidation after uploads/deletes.
- Backend: explicit idempotent featured channel bootstrap for Daily Smiles, Hiring, Classical Dance, Singing. No schema changes or table resets. No sample/fake clips.

## Install
1. Make a copy of your current project. Extract this patch ZIP to C:\Users\mrdgs\Downloads\Send ME_U, preserving the frontend/ and backend/ subfolders and overwriting only listed files.
2. In frontend: npm run build.
3. In backend: npm run build; npx prisma validate.
4. For missing featured channels, with your DATABASE_URL and other backend environment settings configured, run **once** inside backend:
   npx tsx scripts/ensureFeaturedChannels.ts
   Prefer executing this against production using your secure deployment environment, not copying production database secrets into chat. This script requires an existing ADMIN user; set ADMIN_EMAIL if needed.
5. Restart/redeploy backend and frontend; verify the API URL and VITE_USE_MOCK=false for real uploads.
6. Open Daily, tap a channel, choose Add Clip, upload a test short MP4, and swipe between at least two uploaded clips.

## Notes
- Backend already implements GET/POST /channels/:id/clips, likes/comments, signed-media URLs, and the existing frontend already implements scrolling Reels; this patch integrates/repairs those parts rather than replacing stable interfaces.
- If the API has no channel records, the feed remains empty until bootstrap runs. Creating channel cards does not create videos.
- Production local disk media can disappear on ephemeral hosts; use persistent S3-compatible storage for production clips.
- No full local build was possible in this environment because dependency node_modules were not part of the uploaded ZIP.
