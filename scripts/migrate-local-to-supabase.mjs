#!/usr/bin/env node
/**
 * Migrates local data/studyspace-db.json into the main Supabase PostgreSQL database.
 *
 * Usage (from lab2/):
 *   1. Put your real Supabase URLs in .env.local (or pass DATABASE_URL / DIRECT_URL in env):
 *        DATABASE_URL="postgresql://postgres.ywkoddtvhgzskxhaxjxj:<PASSWORD>@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres?pgbouncer=true"
 *        DIRECT_URL="postgresql://postgres.ywkoddtvhgzskxhaxjxj:<PASSWORD>@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres"
 *   2. Run:
 *        npx prisma db push && node scripts/migrate-local-to-supabase.mjs
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    const key = m[1];
    const val = m[2].replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function toDateOrNow(val) {
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? new Date() : val;
  if (typeof val === "string" && val.trim()) {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d;
    if (/^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
      return new Date(`${val.trim()}T00:00:00.000Z`);
    }
  }
  return new Date();
}

function normalizeRole(role) {
  const u = String(role || "").toUpperCase();
  if (u === "PLATFORM_ADMIN") return "PLATFORM_ADMIN";
  if (u === "LIBRARY_OWNER" || u === "OWNER") return "LIBRARY_OWNER";
  if (u === "LIBRARY_MANAGER") return "LIBRARY_MANAGER";
  return "FRONT_DESK_OPERATOR";
}

function normalizeMethod(m) {
  const u = String(m || "").toUpperCase();
  if (u === "CASH" || u === "CARD" || u === "BANK_TRANSFER") return u;
  return "UPI";
}

function normalizeSeatStatus(s) {
  const u = String(s || "").toUpperCase();
  if (u === "OCCUPIED" || u === "EXPIRING" || u === "BLOCKED") return u;
  return "AVAILABLE";
}

function normalizeMembershipStatus(s) {
  const u = String(s || "").toUpperCase();
  if (u === "OVERDUE") return "EXPIRED";
  const valid = new Set([
    "ENQUIRY",
    "PENDING",
    "ACTIVE",
    "EXPIRING",
    "GRACE",
    "EXPIRED",
    "FROZEN",
    "PAUSED",
    "EXITED",
    "BLOCKED",
    "CANCELLED",
    "COMPLETED",
  ]);
  return valid.has(u) ? u : "ACTIVE";
}

async function main() {
  loadEnvLocal();
  const rawUrl = (process.env.DIRECT_URL || process.env.DATABASE_URL || "").trim();
  if (!rawUrl || rawUrl.includes("[YOUR-DATABASE-PASSWORD]") || rawUrl.includes("localhost")) {
    console.error(
      "Error: Set DIRECT_URL / DATABASE_URL to your Supabase connection string with the real password before running."
    );
    process.exit(1);
  }

  const dbJsonPath = path.join(process.cwd(), "data", "studyspace-db.json");
  if (!fs.existsSync(dbJsonPath)) {
    console.error(`Error: Local snapshot not found at ${dbJsonPath}`);
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(dbJsonPath, "utf8"));

  const urlObj = new URL(rawUrl);
  urlObj.searchParams.delete("sslmode");
  const adapter = new PrismaPg({
    connectionString: urlObj.toString(),
    max: 3,
    ssl: { rejectUnauthorized: false },
  });
  const prisma = new PrismaClient({ adapter });

  try {
    const tenants = data.tenants ?? [];
    const defaultTenantId = tenants[0]?.id || "tenant-apex";
    const defaultPassword = process.env.DEFAULT_MIGRATION_PASSWORD || "studyspace123";

    await prisma.$transaction(
      async (tx) => {
        for (const t of tenants) {
          const payload = {
            id: t.id,
            name: t.name,
            slug: t.id,
            code: t.code || "",
            address: t.address || "",
            phone: t.phone || "",
            email: t.email || "",
            status: t.status || "ACTIVE",
            subscriptionPlan: t.subscriptionPlan || "PRO",
            timezone: t.timezone || "Asia/Kolkata",
            receiptPrefix: t.receiptPrefix || t.code || "LIB",
            ownerPinHash: t.ownerPinHash ?? null,
            trialEndsAt: t.trialEndsAt ?? null,
            activeSubscription: t.status !== "SUSPENDED",
            createdAt: toDateOrNow(t.createdAt),
          };
          await tx.tenant.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const u of data.users ?? []) {
          const existingUser = await tx.user.findUnique({ where: { id: u.id } });
          if (existingUser && existingUser.id === "usr-platform-admin") {
            continue;
          }
          const passwordHash =
            u.passwordHash && String(u.passwordHash).includes(":")
              ? u.passwordHash
              : existingUser?.passwordHash && String(existingUser.passwordHash).includes(":")
                ? existingUser.passwordHash
                : hashPassword(defaultPassword);
          const payload = {
            id: u.id,
            tenantId: u.tenantId || defaultTenantId,
            defaultBranchId: u.defaultBranchId ?? null,
            email: u.email,
            phone: u.phone || "",
            name: u.fullName || u.name || u.email,
            passwordHash,
            role: normalizeRole(u.role),
            branchAccessMode: u.branchAccessMode || (normalizeRole(u.role) === "LIBRARY_OWNER" ? "MULTI_BRANCH" : "LOCKED"),
            permissionOverridesJson: JSON.stringify(u.permissionOverrides ?? {}),
            dashboardPrefsJson: JSON.stringify(u.dashboardPrefs ?? {}),
            isActive: u.status !== "INACTIVE",
            tokenVersion: u.tokenVersion ?? 0,
          };
          await tx.user.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const b of data.branches ?? []) {
          const payload = {
            id: b.id,
            tenantId: b.tenantId || defaultTenantId,
            name: b.name,
            code: b.code,
            address: b.address || "",
            phone: b.phone || "",
            mapUrl: b.mapUrl || "",
            amenitiesJson: JSON.stringify(b.amenities ?? []),
            openingHours: b.openingHours || "06:00 AM - 11:00 PM",
            receiptPrefix: b.receiptPrefix || "LIB",
            receiptFooter: b.receiptFooter || "",
            gstin: b.gstin || "",
            gracePeriodDays: b.gracePeriodDays ?? 3,
            expiringWindowDays: b.expiringWindowDays ?? 7,
            seatHoldMinutes: b.seatHoldMinutes ?? 10,
            dailyClosingCutoffTime: b.dailyClosingCutoffTime || "22:00",
            focusRulesConfigJson: JSON.stringify(b.focusRulesConfig ?? {}),
            refundPolicy: b.refundPolicy || "",
            isDefault: Boolean(b.isDefault),
            isActive: b.isActive !== false,
            createdAt: toDateOrNow(b.createdAt),
          };
          await tx.branch.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const s of data.shifts ?? []) {
          const payload = {
            id: s.id,
            tenantId: s.tenantId || defaultTenantId,
            branchId: s.branchId ?? null,
            code: s.code,
            name: s.name,
            startTime: s.startTime,
            endTime: s.endTime,
            crossesMidnight: Boolean(s.crossesMidnight),
          };
          await tx.shift.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const p of data.plans ?? []) {
          const payload = {
            id: p.id,
            tenantId: p.tenantId || defaultTenantId,
            branchId: p.branchId ?? null,
            name: p.name,
            durationDays: p.durationDays,
            basePricePaise: p.basePricePaise ?? Math.round((p.basePrice || 0) * 100),
            savePercent: p.savePercent ?? null,
            popular: Boolean(p.popular),
            isActive: true,
          };
          await tx.plan.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const se of data.seats ?? []) {
          const payload = {
            id: se.id,
            tenantId: se.tenantId || defaultTenantId,
            branchId: se.branchId ?? null,
            roomId: se.roomId ?? null,
            seatCode: se.seatCode,
            floor: se.floor ?? 1,
            zone: se.zone || "AC_SILENT",
            rowIndex: se.rowIndex ?? null,
            colIndex: se.colIndex ?? null,
            rowLabel: se.rowLabel ?? null,
            type: se.type === "ROTATIONAL" ? "ROTATIONAL" : "RESERVED",
            status: normalizeSeatStatus(se.status),
            currentStudentId: se.currentStudentId ?? null,
            currentStudentName: se.currentStudentName ?? null,
            currentStudentPhone: se.currentStudentPhone ?? null,
            currentShiftId: se.currentShiftId ?? null,
            expiryDate: se.expiryDate ?? null,
            balanceDuePaise: se.balanceDuePaise ?? Math.round((se.balanceDue ?? 0) * 100),
            blockedReason: se.blockedReason ?? null,
            isActive: se.isActive !== false,
          };
          await tx.seat.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        const studentIds = new Set();
        const planIds = new Set((data.plans ?? []).map((p) => p.id));
        const shiftIds = new Set((data.shifts ?? []).map((s) => s.id));
        const seatIds = new Set((data.seats ?? []).map((s) => s.id));

        for (const st of data.students ?? []) {
          studentIds.add(st.id);
          const payload = {
            id: st.id,
            tenantId: st.tenantId || defaultTenantId,
            branchId: st.branchId ?? null,
            studentCode: st.studentCode,
            fullName: st.fullName,
            phone: st.phone || "",
            email: st.email || "",
            avatarUrl: st.avatarUrl ?? null,
            status: st.status || "ACTIVE",
            kycDocType: st.kycDocType || "Aadhaar Card",
            emergencyContact: st.emergencyContact || "",
            dateOfBirth: st.dateOfBirth ?? null,
            gender: st.gender ?? null,
            address: st.address || "",
            examTarget: st.examTarget || "",
            guardianName: st.guardianName ?? null,
            guardianPhone: st.guardianPhone ?? null,
            isMinor: Boolean(st.isMinor),
            notes: st.notes || "",
            depositPaise: st.depositPaise ?? Math.round((st.deposit || 0) * 100),
            activeMembershipJson: st.activeMembership ? JSON.stringify(st.activeMembership) : null,
            pastMembershipsJson: JSON.stringify(st.pastMemberships ?? []),
            isActive: st.status !== "EXITED",
            joinDate: st.joinDate || new Date().toISOString().slice(0, 10),
          };
          await tx.student.upsert({ where: { id: payload.id }, create: payload, update: payload });

          const m = st.activeMembership;
          if (m && planIds.has(m.planId) && shiftIds.has(m.shiftId) && seatIds.has(m.seatId)) {
            const mp = {
              id: m.id,
              tenantId: st.tenantId || defaultTenantId,
              branchId: st.branchId ?? null,
              studentId: st.id,
              planId: m.planId,
              shiftId: m.shiftId,
              seatId: m.seatId,
              startDate: m.startDate,
              endDate: m.endDate,
              feePaise: m.feePaise ?? Math.round((m.fee || 0) * 100),
              depositPaise: st.depositPaise ?? Math.round((st.deposit || 0) * 100),
              paidAmountPaise: m.paidAmountPaise ?? Math.round((m.paidAmount || 0) * 100),
              balanceDuePaise: m.balanceDuePaise ?? Math.round((m.balanceDue || 0) * 100),
              status: normalizeMembershipStatus(m.status),
            };
            await tx.membership.upsert({ where: { id: mp.id }, create: mp, update: mp });
          }
        }

        for (const p of data.payments ?? []) {
          if (!studentIds.has(p.studentId)) continue;
          const payload = {
            id: p.id,
            tenantId: p.tenantId || defaultTenantId,
            studentId: p.studentId,
            studentName: p.studentName || "",
            studentPhone: p.studentPhone || "",
            receiptNo: p.receiptNo,
            amountPaise: p.amountPaise ?? Math.round((p.amount || 0) * 100),
            balanceRemainingPaise: p.balanceRemainingPaise ?? Math.round((p.balanceRemaining || 0) * 100),
            method: normalizeMethod(p.method),
            transactionType: p.transactionType || "ADMISSION",
            refId: p.refId ?? null,
            isRefund: p.transactionType === "REFUND",
            originalPaymentId: p.originalPaymentId ?? null,
            idempotencyKey: p.idempotencyKey ?? null,
            planName: p.planName || "",
            seatCode: p.seatCode || "",
            notes: p.notes || "",
            recordedAt: toDateOrNow(p.date),
          };
          await tx.payment.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        const atts = (data.attendance?.length ? data.attendance : data.attendances) ?? [];
        for (const a of atts) {
          if (!studentIds.has(a.studentId)) continue;
          const payload = {
            id: a.id,
            tenantId: a.tenantId || defaultTenantId,
            studentId: a.studentId,
            studentName: a.studentName || "",
            studentPhone: a.studentPhone || "",
            seatCode: a.seatCode || "",
            shiftId: a.shiftId ?? null,
            shiftName: a.shiftName || "",
            type: a.type === "CHECK_OUT" ? "CHECK_OUT" : "CHECK_IN",
            source: a.source || "STAFF_TERMINAL",
            date: a.date || "",
            timeLabel: a.timestamp || "",
            overstayStatus: a.overstayStatus ?? null,
            overstayMinutes: a.overstayMinutes ?? null,
            idempotencyKey: a.idempotencyKey ?? null,
            timestamp: toDateOrNow(a.date),
          };
          await tx.attendance.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const e of data.expenses ?? []) {
          const payload = {
            id: e.id,
            tenantId: e.tenantId || defaultTenantId,
            category: e.category || "OTHER",
            description: e.description || "",
            amountPaise: e.amountPaise ?? Math.round((e.amount || 0) * 100),
            expenseDate: e.date || "",
            reference: e.reference ?? null,
            recordedBy: e.recordedBy || "",
          };
          await tx.expense.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const dc of data.dailyClosings ?? []) {
          const sys = dc.systemCashPaise ?? Math.round((dc.systemCash || 0) * 100);
          const cnt = dc.countedCashPaise ?? Math.round((dc.countedCash || 0) * 100);
          const payload = {
            id: dc.id,
            tenantId: dc.tenantId || defaultTenantId,
            closingDate: dc.date,
            systemCashPaise: sys,
            countedCashPaise: cnt,
            variancePaise: dc.variancePaise ?? cnt - sys,
            cashAdmissionsPaise: dc.cashAdmissionsPaise ?? 0,
            cashDuesPaise: dc.cashDuesPaise ?? 0,
            cashRefundsPaise: dc.cashRefundsPaise ?? 0,
            denominationsJson: JSON.stringify(dc.denominations ?? {}),
            reason: dc.reason ?? null,
            operatorId: dc.closedByUserId || "usr-apex-owner",
            closedBy: dc.closedBy || "",
            closedByRole: dc.closedByRole ?? null,
            status: dc.status || "RECONCILED",
            idempotencyKey: dc.idempotencyKey ?? null,
          };
          await tx.dailyClosing.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const rl of data.roomLayouts ?? []) {
          const payload = {
            id: rl.id,
            tenantId: rl.tenantId || defaultTenantId,
            name: rl.name,
            floor: rl.floor ?? 1,
            rows: rl.rows ?? 4,
            cols: rl.cols ?? 5,
            aisleAfterColsJson: JSON.stringify(rl.aisleAfterCols ?? []),
            cellsJson: JSON.stringify(rl.cells ?? []),
          };
          await tx.roomLayout.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const l of data.lockers ?? []) {
          const payload = {
            id: l.id,
            tenantId: l.tenantId || defaultTenantId,
            lockerCode: l.lockerCode,
            floor: l.floor ?? 1,
            rentPaise: l.rentPaise ?? 15000,
            depositPaise: l.depositPaise ?? 20000,
            status: l.status || "AVAILABLE",
            keyStatus: l.keyStatus || "AT_DESK",
            studentId: l.assignedStudentId ?? null,
            assignedStudentName: l.assignedStudentName ?? null,
            assignedAt: l.assignedAt ? toDateOrNow(l.assignedAt) : null,
          };
          await tx.locker.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const asess of data.activeSessions ?? []) {
          const payload = {
            id: `${asess.tenantId || defaultTenantId}:${asess.studentId}`,
            tenantId: asess.tenantId || defaultTenantId,
            studentId: asess.studentId,
            studentName: asess.studentName,
            seatCode: asess.seatCode,
            shiftId: asess.shiftId ?? null,
            shiftName: asess.shiftName,
            shiftEndTime: asess.shiftEndTime ?? null,
            scheduledEndIso: asess.scheduledEndIso ?? null,
            checkInTime: asess.checkInTime,
            date: asess.date,
            elapsedMinutes: asess.elapsedMinutes ?? null,
            isOverstaying: Boolean(asess.isOverstaying),
            overstayStatus: asess.overstayStatus ?? null,
            overstayMinutes: asess.overstayMinutes ?? null,
          };
          await tx.activeSession.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }

        for (const al of data.auditLogs ?? []) {
          const payload = {
            id: al.id,
            tenantId: al.tenantId || defaultTenantId,
            userId: null,
            actorName: al.actorName || "",
            actorRole: al.actorRole || "LIBRARY_OWNER",
            action: al.action,
            entityName: al.entityType || "TENANT",
            entityId: al.entityId || "",
            beforeState: al.beforeState ? JSON.stringify(al.beforeState) : null,
            afterState: al.afterState ? JSON.stringify(al.afterState) : null,
            reason: al.details || al.reason || null,
            timestamp: toDateOrNow(al.timestamp),
          };
          await tx.auditLog.upsert({ where: { id: payload.id }, create: payload, update: payload });
        }
      },
      { maxWait: 15000, timeout: 60000 }
    );

    const [tCount, uCount, sCount, stCount] = await Promise.all([
      prisma.tenant.count(),
      prisma.user.count(),
      prisma.seat.count(),
      prisma.student.count(),
    ]);
    console.log(
      `Migration complete -> Supabase Postgres now has ${tCount} tenants, ${uCount} users, ${sCount} seats, ${stCount} students.`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
