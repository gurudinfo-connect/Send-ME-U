-- A video can be posted as a Reel (default, the old behaviour) or as a normal post.
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "isReel" BOOLEAN NOT NULL DEFAULT true;
