# StudySpace OS — Production Operations & Recovery Runbook

## 1. Environment & Secrets Isolation
1. Configure Vercel Production environment variables cleanly from `.env.example` (minimum 32-byte random hex for `SESSION_SECRET` and `QR_TOKEN_SECRET`, plus `SECRET_ENCRYPTION_KEY`, `CRON_SECRET`, `DOOR_ACCESS_WEBHOOK_SECRET`, Cashfree keys, and OAuth keys).
2. **Database Separation:** Never point local/staging `.env.local` or CI runners at the live production Supabase database; maintain a separate Supabase staging project for pre-release checks and restore drills.
3. Rotate secrets immediately if any credential leaves server-side env storage; never place secrets in `NEXT_PUBLIC_*` variables.

## 2. Database Schema & Migration Order (Supabase PostgreSQL)
1. Schema changes must remain additive (`ADD COLUMN IF NOT EXISTS`, nullable `@unique`, backward-safe JSON defaults) so running serverless lambdas remain compatible during rollouts.
2. **Always apply DB changes before promoting Vercel deployments** using `DIRECT_URL` (port `5432`, not PgBouncer port `6543`):
   ```bash
   set -a && source .env.production && set +a
   psql "$DIRECT_URL" -f prisma/sql/phase0_foundation.sql
   psql "$DIRECT_URL" -f prisma/sql/dashboard_home_migration.sql
   psql "$DIRECT_URL" -f prisma/sql/tenant_branch_slugs.sql
   psql "$DIRECT_URL" -f prisma/sql/seat_overlap_exclusion.sql
   npx prisma db push
   npx prisma generate
   ```
3. Legacy JSON-to-Postgres migration check: `npx tsx scripts/migrate-json-to-pg.ts`.

## 3. Health Monitoring & Alerting
- **Endpoint:** `GET /api/health`
  - Runs a bounded (`3000ms`) PostgreSQL `SELECT 1` probe in production and returns `{ status: "ok", latencyMs, uptimeSeconds, database: { mode, status }, memory }` with `x-request-id`.
  - Returns HTTP `503` if Postgres cannot respond within timeout.
- **Configured Alert Triggers:**
  - External uptime probe (BetterStack / UptimeRobot / Vercel Monitoring) polling `GET /api/health` every 60s -> alert immediately on `>= 2` consecutive non-200 responses or `latencyMs > 2500ms`.
  - Vercel Log Monitoring / Log Drain filtering structured JSON logs (`level:"error"`, `p95` route latency, `cashfree.*`, `cron.*`).
  - Daily Cron check (`vercel.json` `0 1 * * *` -> `/api/cron/lifecycle` authenticated via `Bearer $CRON_SECRET`): alert if cron returns non-200 or misses a 24h run.

## 4. Backup, RPO / RTO & Restore Drill Procedure
- **Targets:** RPO `<= 24 hours` (daily automated Supabase backups; `<= 5 minutes` when Supabase PITR is enabled), RTO `<= 1 hour`.
- **Off-Site Encrypted Copy:** Weekly scheduled encrypted dump archived outside Supabase:
  ```bash
  pg_dump "$DIRECT_URL" --format=custom --no-owner --no-privileges \
    -f "studyspace-prod-$(date -u +%Y%m%d).dump"
  ```
- **Quarterly Restore Drill (Mandatory Evidence):**
  1. Restore the latest backup into an isolated **staging** Supabase database (`pg_restore --clean --if-exists --no-owner -d "$STAGING_DIRECT_URL" <dump>`).
  2. Point staging app instance to that DB and hit `GET /api/health` (expect HTTP `200`).
  3. Verify `Tenant`, `Branch`, `Student`, `Payment`, and `AuditLog` row counts match the production snapshot, and confirm receipt HMAC / audit log chains remain intact.
  4. Record restore duration, date, and operator name in the release sign-off sheet.

## 5. Rollback Procedure
- Because database changes are additive, code regressions can be rolled back in `< 1 minute` by promoting the previous verified deployment in Vercel (`vercel rollback`).
- If a billing/webhook issue occurs, pause traffic only via feature flag or Cashfree mode switch, inspect correlated `x-request-id` JSON logs, and never delete append-only `Payment` or `AuditLog` rows.
