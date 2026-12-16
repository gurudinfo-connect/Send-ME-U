DO $$ BEGIN
  CREATE TYPE "PresenceAudience" AS ENUM ('EVERYONE', 'FOLLOWERS', 'CONTACTS', 'NOBODY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "user_settings" ADD COLUMN IF NOT EXISTS "lastSeenAudience" "PresenceAudience" NOT NULL DEFAULT 'EVERYONE';

-- people who had already switched both toggles off keep that choice
UPDATE "user_settings" SET "lastSeenAudience" = 'NOBODY' WHERE "showLastSeen" = false AND "showOnlineStatus" = false;
