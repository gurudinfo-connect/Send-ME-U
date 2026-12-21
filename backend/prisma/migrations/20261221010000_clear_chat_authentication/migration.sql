ALTER TABLE "conversation_members" ADD COLUMN IF NOT EXISTS "allowPartnerClear" BOOLEAN NOT NULL DEFAULT false;
