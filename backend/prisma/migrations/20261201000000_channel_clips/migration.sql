-- Channel clips. Authenticated upload permissions are enforced by API routes.
CREATE TABLE "channel_clips" (
    "id" UUID NOT NULL,
    "channelId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "caption" TEXT NOT NULL DEFAULT '',
    "mediaKey" TEXT NOT NULL,
    "thumbKey" TEXT,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "channel_clips_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "channel_clips_channelId_createdAt_idx" ON "channel_clips"("channelId", "createdAt" DESC);
CREATE INDEX "channel_clips_authorId_idx" ON "channel_clips"("authorId");
ALTER TABLE "channel_clips" ADD CONSTRAINT "channel_clips_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "channel_clips" ADD CONSTRAINT "channel_clips_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
