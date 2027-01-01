-- Scale-safe unique branch slugs & tenant code index (PostgreSQL / Supabase)
-- Safe and idempotent to run multiple times without data loss.

ALTER TABLE "Branch"
  ADD COLUMN IF NOT EXISTS "slug" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Branch_slug_key"
  ON "Branch"("slug");

CREATE INDEX IF NOT EXISTS "Tenant_code_idx"
  ON "Tenant"("code");
