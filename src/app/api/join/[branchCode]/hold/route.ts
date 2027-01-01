import { NextResponse } from "next/server";
import crypto from "crypto";
import { appendAuditLog, getDatabase, saveDatabase } from "@/lib/db";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import {
  findBranchAndRedirectBySlugOrCode,
  UNAVAILABLE_PUBLIC_PAGE_MESSAGE,
} from "@/lib/domain/public-branch";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import {
  createSeatHoldRecord,
  isSeatHeldForShift,
  pruneExpiredHolds,
} from "@/lib/domain/seat-holds";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import {
  ensureFullDayShiftForTenant,
  getTenantExtensionMeta,
  isShiftsEnabled,
  setTenantExtensionMeta,
} from "@/lib/domain/tenant-meta";
import {
  extractClientIp,
  hashIpAddress,
  parseCookieFromRequest,
  verifyJoinVerifiedToken,
} from "@/lib/student-auth";

const JOIN_DEVICE_COOKIE = "ss_join_device";
const MAX_DAILY_HOLDS = 3;

function resolveJoinDeviceKey(request: Request): { deviceId: string; isNew: boolean } {
  const existing =
    parseCookieFromRequest(request, JOIN_DEVICE_COOKIE) ||
    request.headers.get("x-studyspace-device")?.trim();
  if (existing && existing.length >= 8) {
    return { deviceId: existing.slice(0, 64), isNew: false };
  }
  const fp = crypto
    .createHash("sha256")
    .update(`${extractClientIp(request)}|${request.headers.get("user-agent") || ""}|${crypto.randomUUID()}`)
    .digest("hex")
    .slice(0, 24);
  return { deviceId: fp, isNew: true };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ branchCode: string }> }
) {
  const ipHash = hashIpAddress(extractClientIp(request));
  const ipRate = await checkDistributedRateLimit(`join-hold:${ipHash}`, 25, 15 * 60_000);
  if (!ipRate.allowed) {
    return NextResponse.json(
      { success: false, error: "Too many seat hold attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(ipRate.retryAfterSeconds) } }
    );
  }

  const { branchCode } = await context.params;
  const code = decodeURIComponent(branchCode || "").trim().toUpperCase();

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const lookup = findBranchAndRedirectBySlugOrCode(db, code);
    const branch = lookup.branch;
    const tenant = branch ? (db.tenants || []).find((t) => t.id === branch.tenantId) : null;
    if (
      !branch ||
      (tenant && tenant.status === "SUSPENDED") ||
      (branch.publicStatus || "PUBLISHED") !== "PUBLISHED"
    ) {
      return NextResponse.json(
        { success: false, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE },
        { status: 404 }
      );
    }
    if ((branch.selfAdmissionMode || "ONLINE_PAYMENT") === "ENQUIRY_ONLY") {
      return NextResponse.json(
        { success: false, error: "Online seat selection is disabled for this branch." },
        { status: 403 }
      );
    }

    const verified = verifyJoinVerifiedToken(request, branch.id);
    const { deviceId, isNew: isNewDevice } = resolveJoinDeviceKey(request);
    const holderRef = verified ? `join:${verified.phone}` : `device:${deviceId}`;

    const body = (await request.json().catch(() => null)) as {
      seatId?: string;
      shiftId?: string;
    } | null;

    const shiftsEnabled = isShiftsEnabled(db, branch.tenantId);
    const resolvedShiftId = shiftsEnabled
      ? body?.shiftId
      : body?.shiftId || ensureFullDayShiftForTenant(db, branch.tenantId).id;

    if (!body?.seatId || !resolvedShiftId) {
      return NextResponse.json(
        { success: false, error: "seatId and shiftId are required." },
        { status: 400 }
      );
    }

    const seat = (db.seats || []).find(
      (s) =>
        s.id === body.seatId &&
        s.isActive !== false &&
        (!s.tenantId || s.tenantId === branch.tenantId) &&
        (!s.branchId || s.branchId === branch.id)
    );
    if (!seat) {
      return NextResponse.json({ success: false, error: "Seat not found." }, { status: 404 });
    }

    const shifts = (db.shifts || []).filter(
      (s) => !s.tenantId || s.tenantId === branch.tenantId
    );
    const derived = deriveSeatStatusForShift(
      seat,
      (db.students || []).filter((st) => (st.tenantId || "tenant-apex") === branch.tenantId),
      resolvedShiftId,
      shifts
    );
    if (derived.status !== "AVAILABLE") {
      return NextResponse.json(
        { success: false, error: `Seat ${seat.seatCode} is not available for this shift.` },
        { status: 409 }
      );
    }

    const extMeta = getTenantExtensionMeta(db, branch.tenantId);
    const todayIst = getTodayIstDateString();
    const phoneKey = verified ? `phone:${verified.phone}` : `device:${hashIpAddress(deviceId)}`;
    const deviceKey = `device:${hashIpAddress(deviceId)}`;
    const counters = { ...(extMeta.holdAbuseCounters || {}) };
    const phoneCounter =
      counters[phoneKey]?.dateIst === todayIst
        ? counters[phoneKey]
        : { dateIst: todayIst, count: 0, abandonedCount: 0 };
    const deviceCounter =
      counters[deviceKey]?.dateIst === todayIst
        ? counters[deviceKey]
        : { dateIst: todayIst, count: 0, abandonedCount: 0 };

    const nowMs = Date.now();
    const activePhoneLock =
      phoneCounter.blockedUntil && Date.parse(phoneCounter.blockedUntil) > nowMs;
    const activeDeviceLock =
      deviceCounter.blockedUntil && Date.parse(deviceCounter.blockedUntil) > nowMs;

    if (activePhoneLock || activeDeviceLock) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Online seat selection is temporarily paused on this device. Please skip seat selection and pick your seat at the library.",
        },
        { status: 429 }
      );
    }

    // Count expired or replaced holds toward daily limit & block after >3 abandoned/replaced holds (C5 / PP-X13)
    const rawHolds = extMeta.seatHolds || [];
    const activeHolds = pruneExpiredHolds(rawHolds);
    const expiredForHolder = rawHolds.filter(
      (h) => h.holderRef === holderRef && Date.parse(h.expiresAt) <= nowMs
    ).length;
    const replacedForHolder = activeHolds.some((h) => h.holderRef === holderRef) ? 1 : 0;

    if (phoneCounter.count >= MAX_DAILY_HOLDS || deviceCounter.count >= MAX_DAILY_HOLDS) {
      const blockedUntil = new Date(nowMs + 24 * 3600_000).toISOString();
      counters[phoneKey] = {
        ...phoneCounter,
        abandonedCount: phoneCounter.abandonedCount + expiredForHolder + replacedForHolder,
        blockedUntil,
      };
      counters[deviceKey] = {
        ...deviceCounter,
        abandonedCount: deviceCounter.abandonedCount + expiredForHolder + replacedForHolder,
        blockedUntil,
      };
      setTenantExtensionMeta(db, branch.tenantId, (prev) => ({
        ...prev,
        holdAbuseCounters: counters,
      }));
      appendAuditLog(db, {
        tenantId: branch.tenantId,
        actorId: holderRef,
        actorName: verified ? `Applicant ******${verified.phone.slice(-4)}` : `Self-join device`,
        actorRole: "FRONT_DESK_OPERATOR",
        action: "SETTINGS_UPDATE",
        entityType: "SEAT",
        entityId: seat.id,
        details: `Blocked seat holds for 24h after exceeding ${MAX_DAILY_HOLDS} holds today on ${branch.code}`,
      });
      await saveDatabase(db);
      return NextResponse.json(
        {
          success: false,
          error:
            "Too many seat changes from this device. Please skip seat selection and choose your seat at the library desk.",
        },
        { status: 429 }
      );
    }

    const conflictHold = isSeatHeldForShift(
      activeHolds,
      seat.id,
      resolvedShiftId,
      holderRef
    );
    if (conflictHold) {
      return NextResponse.json(
        {
          success: false,
          error: `Seat ${seat.seatCode} was just picked by another applicant. Please choose another seat or select one at the library.`,
        },
        { status: 409 }
      );
    }

    const hold = createSeatHoldRecord({
      tenantId: branch.tenantId,
      seatId: seat.id,
      shiftId: resolvedShiftId,
      holderRef,
      holdMinutes: branch.seatHoldMinutes ?? 10,
    });

    counters[phoneKey] = {
      dateIst: todayIst,
      count: phoneCounter.count + 1,
      abandonedCount: phoneCounter.abandonedCount + expiredForHolder + replacedForHolder,
    };
    counters[deviceKey] = {
      dateIst: todayIst,
      count: deviceCounter.count + 1,
      abandonedCount: deviceCounter.abandonedCount + expiredForHolder + replacedForHolder,
    };

    // Enforce max 1 active hold per verified phone & device (replace any earlier hold cleanly)
    setTenantExtensionMeta(db, branch.tenantId, (prev) => ({
      ...prev,
      holdAbuseCounters: counters,
      seatHolds: [
        hold,
        ...activeHolds.filter((h) => h.holderRef !== holderRef),
      ],
    }));

    await saveDatabase(db);

    const res = NextResponse.json({
      success: true,
      holdsRemainingToday: Math.max(0, MAX_DAILY_HOLDS - counters[phoneKey].count),
      hold: {
        id: hold.id,
        seatId: hold.seatId,
        seatCode: seat.seatCode,
        shiftId: hold.shiftId,
        expiresAt: hold.expiresAt,
      },
    });
    if (isNewDevice) {
      res.cookies.set(JOIN_DEVICE_COOKIE, deviceId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return res;
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ branchCode: string }> }
) {
  const { branchCode } = await context.params;
  const code = decodeURIComponent(branchCode || "").trim().toUpperCase();

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const branch = findBranchAndRedirectBySlugOrCode(db, code).branch;
    if (!branch) {
      return NextResponse.json({ success: true, released: 0 });
    }
    const verified = verifyJoinVerifiedToken(request, branch.id);
    const deviceCookie =
      parseCookieFromRequest(request, JOIN_DEVICE_COOKIE) ||
      request.headers.get("x-studyspace-device")?.trim();
    const holderRefs = new Set<string>();
    if (verified) holderRefs.add(`join:${verified.phone}`);
    if (deviceCookie) holderRefs.add(`device:${deviceCookie.slice(0, 64)}`);
    if (holderRefs.size === 0) {
      return NextResponse.json({ success: true, released: 0 });
    }
    let released = 0;
    setTenantExtensionMeta(db, branch.tenantId, (prev) => {
      const active = pruneExpiredHolds(prev.seatHolds || []);
      const filtered = active.filter((h) => !holderRefs.has(h.holderRef));
      released = active.length - filtered.length;
      return { ...prev, seatHolds: filtered };
    });
    if (released > 0) await saveDatabase(db);
    return NextResponse.json({ success: true, released });
  });
}
