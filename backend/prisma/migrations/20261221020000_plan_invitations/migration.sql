CREATE TABLE IF NOT EXISTS "couple_plan_invites" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "coupleId" UUID NOT NULL,
  "createdById" UUID NOT NULL,
  "proposedById" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "location" TEXT NOT NULL DEFAULT '',
  "startTime" TIMESTAMP(3) NOT NULL,
  "endTime" TIMESTAMP(3) NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'pending',
  "rev" INTEGER NOT NULL DEFAULT 1,
  "appointmentId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT (now() AT TIME ZONE 'UTC'),
  CONSTRAINT "couple_plan_invites_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "couple_plan_invites_coupleId_status_idx" ON "couple_plan_invites" ("coupleId", "status");
