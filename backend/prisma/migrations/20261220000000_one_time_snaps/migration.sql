ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "oneTime" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS "message_snap_views" (
  "messageId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "savedAt" TIMESTAMP(3),
  CONSTRAINT "message_snap_views_pkey" PRIMARY KEY ("messageId", "userId")
);
CREATE INDEX IF NOT EXISTS "message_snap_views_openedAt_idx" ON "message_snap_views"("openedAt");
DO $$ BEGIN
  ALTER TABLE "message_snap_views" ADD CONSTRAINT "message_snap_views_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "message_snap_views" ADD CONSTRAINT "message_snap_views_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
