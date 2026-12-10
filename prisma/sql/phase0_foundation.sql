-- Phase 0 Foundation Hardening Migration (Idempotent PostgreSQL / Supabase)
-- Run alongside prisma/sql/dashboard_home_migration.sql and prisma/sql/seat_overlap_exclusion.sql

CREATE TABLE IF NOT EXISTS "RateLimitBucket" (
  "key" TEXT NOT NULL,
  "timestampsJson" TEXT NOT NULL DEFAULT '[]',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

CREATE INDEX IF NOT EXISTS "RateLimitBucket_expiresAt_idx"
  ON "RateLimitBucket"("expiresAt");
