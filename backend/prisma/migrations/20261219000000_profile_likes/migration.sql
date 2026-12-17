CREATE TABLE IF NOT EXISTS "profile_likes" (
  "likerId" UUID NOT NULL,
  "likedId" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "profile_likes_pkey" PRIMARY KEY ("likerId", "likedId")
);
CREATE INDEX IF NOT EXISTS "profile_likes_likedId_createdAt_idx" ON "profile_likes"("likedId", "createdAt");
DO $$ BEGIN
  ALTER TABLE "profile_likes" ADD CONSTRAINT "profile_likes_likerId_fkey" FOREIGN KEY ("likerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "profile_likes" ADD CONSTRAINT "profile_likes_likedId_fkey" FOREIGN KEY ("likedId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
