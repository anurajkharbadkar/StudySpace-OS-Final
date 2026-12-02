# StudySpace OS — Production Deployment & Operations Runbook

## 1. Environment Setup
1. Copy `.env.example` to `.env.production` and populate `DATABASE_URL`, `SESSION_SECRET`, and `QR_TOKEN_SECRET` (minimum 32-byte random hex).
2. Never reuse `SESSION_SECRET` or `QR_TOKEN_SECRET` across staging and production.

## 2. Database & Migration
1. Apply Prisma schema migrations:
   ```bash
   npx prisma migrate deploy
   ```
2. Migrate existing local JSON repository data (`data/studyspace-db.json`) into PostgreSQL and verify checksums:
   ```bash
   npx tsx scripts/migrate-json-to-pg.ts
   ```

## 3. Container Build & Launch
```bash
docker build -t studyspace-os:latest .
docker run -d --name studyspace-os --env-file .env.production -p 3000:3000 studyspace-os:latest
```

## 4. Health Monitoring
- Endpoint: `GET /api/health`
- Expected HTTP `200` with `"status": "ok"`, database status, uptime, and memory usage.

## 5. Backup & Disaster Recovery
- Schedule daily automated PostgreSQL dumps (`pg_dump --format=custom`) to encrypted object storage with 30-day retention.
- Verify restoration quarterly on a staging instance using `pg_restore` followed by `GET /api/health` and row-count checks.
