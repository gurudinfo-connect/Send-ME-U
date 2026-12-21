ALTER TABLE "couple_appointments" ADD COLUMN IF NOT EXISTS "proposedById" UUID;
CREATE INDEX IF NOT EXISTS "couple_appointments_pending_idx" ON "couple_appointments" ("coupleId", "status");
