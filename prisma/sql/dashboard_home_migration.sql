-- Dashboard Home & Focus Rules incremental schema sync (PostgreSQL / Supabase)
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "dashboardPrefsJson" TEXT NOT NULL DEFAULT '{}';

ALTER TABLE "Branch"
  ADD COLUMN IF NOT EXISTS "dailyClosingCutoffTime" TEXT NOT NULL DEFAULT '22:00',
  ADD COLUMN IF NOT EXISTS "focusRulesConfigJson" TEXT NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS "DailyBranchSummary" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "branchId" TEXT,
  "businessDate" TEXT NOT NULL,
  "totalCollectionPaise" INTEGER NOT NULL DEFAULT 0,
  "cashPaise" INTEGER NOT NULL DEFAULT 0,
  "upiPaise" INTEGER NOT NULL DEFAULT 0,
  "cardPaise" INTEGER NOT NULL DEFAULT 0,
  "bankPaise" INTEGER NOT NULL DEFAULT 0,
  "expensesPaise" INTEGER NOT NULL DEFAULT 0,
  "activeStudentsCount" INTEGER NOT NULL DEFAULT 0,
  "checkInsCount" INTEGER NOT NULL DEFAULT 0,
  "occupiedSeatsCount" INTEGER NOT NULL DEFAULT 0,
  "totalSeatsCount" INTEGER NOT NULL DEFAULT 0,
  "occupancyPercent" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DailyBranchSummary_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DailyBranchSummary_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "DailyBranchSummary_tenantId_branchId_businessDate_key"
  ON "DailyBranchSummary"("tenantId", "branchId", "businessDate");
CREATE INDEX IF NOT EXISTS "DailyBranchSummary_tenantId_idx"
  ON "DailyBranchSummary"("tenantId");
CREATE INDEX IF NOT EXISTS "DailyBranchSummary_tenantId_branchId_businessDate_idx"
  ON "DailyBranchSummary"("tenantId", "branchId", "businessDate");

CREATE TABLE IF NOT EXISTS "FocusEvent" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "branchId" TEXT,
  "userId" TEXT NOT NULL,
  "ruleId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "countAtTime" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FocusEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FocusEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "FocusEvent_tenantId_idx"
  ON "FocusEvent"("tenantId");
CREATE INDEX IF NOT EXISTS "FocusEvent_tenantId_branchId_idx"
  ON "FocusEvent"("tenantId", "branchId");
CREATE INDEX IF NOT EXISTS "FocusEvent_tenantId_userId_createdAt_idx"
  ON "FocusEvent"("tenantId", "userId", "createdAt");
