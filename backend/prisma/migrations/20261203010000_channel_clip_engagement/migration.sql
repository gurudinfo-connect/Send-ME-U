-- Channel reel likes and comments, preserving existing channel clips.
CREATE TABLE "channel_clip_likes" (
    "clipId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "channel_clip_likes_pkey" PRIMARY KEY ("clipId","userId")
);
CREATE INDEX "channel_clip_likes_userId_idx" ON "channel_clip_likes"("userId");
ALTER TABLE "channel_clip_likes" ADD CONSTRAINT "channel_clip_likes_clipId_fkey" FOREIGN KEY ("clipId") REFERENCES "channel_clips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "channel_clip_likes" ADD CONSTRAINT "channel_clip_likes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "channel_clip_comments" (
    "id" UUID NOT NULL,
    "clipId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "channel_clip_comments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "channel_clip_comments_clipId_createdAt_idx" ON "channel_clip_comments"("clipId", "createdAt" DESC);
CREATE INDEX "channel_clip_comments_userId_idx" ON "channel_clip_comments"("userId");
ALTER TABLE "channel_clip_comments" ADD CONSTRAINT "channel_clip_comments_clipId_fkey" FOREIGN KEY ("clipId") REFERENCES "channel_clips"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "channel_clip_comments" ADD CONSTRAINT "channel_clip_comments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
