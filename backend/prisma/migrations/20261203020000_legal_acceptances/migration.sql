CREATE TABLE "LegalAcceptance" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "version" VARCHAR(64) NOT NULL,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "method" VARCHAR(32) NOT NULL,
  CONSTRAINT "LegalAcceptance_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LegalAcceptance_userId_version_idx" ON "LegalAcceptance"("userId", "version");
ALTER TABLE "LegalAcceptance" ADD CONSTRAINT "LegalAcceptance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
