-- Premium accounts (the ribbon on the profile and in suggestions). Off for everyone until billing turns it on.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "isPremium" BOOLEAN NOT NULL DEFAULT false;
