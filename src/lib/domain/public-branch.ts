import { computePlanAdmissionCharge } from "@/lib/domain/billing-rules";
import { getTodayIstDateString } from "@/lib/domain/formatters";
import { IST_OFFSET_MINUTES, parseTimeToMinutes } from "@/lib/domain/overstay";
import {
  BRANCH_AMENITIES,
  isPreviousSlugActive,
  normalizePublicImageUrl,
} from "@/lib/domain/public-branch-catalog";
import { deriveDefaultRoomLayoutFromSeats } from "@/lib/domain/seat-layout";
import { isSeatHeldForShift, pruneExpiredHolds } from "@/lib/domain/seat-holds";
import { isSampleRecord } from "@/lib/domain/sample-data";
import { deriveSeatStatusForShift } from "@/lib/domain/seat-occupancy";
import { sortShiftsChronologically } from "@/lib/domain/shift-collision";
import {
  getStudentAppSettings,
  getTenantExtensionMeta,
  getTenantModules,
} from "@/lib/domain/tenant-meta";
import { isLiveOtpConfigured } from "@/lib/providers/messaging";
import type {
  AcousticZoneMode,
  AvailabilityDisplayMode,
  Branch,
  BranchAcousticZone,
  BranchPhoto,
  MembershipPlan,
  PublicBranchStatus,
  SafetyProofLevel,
  Seat,
  SelfAdmissionMode,
  Shift,
  Student,
  StudySpaceDatabase,
} from "@/types";

export interface PublicSafetySignal {
  id: string;
  level: SafetyProofLevel;
  note?: string;
  photoUrl?: string;
  certNumber?: string;
  issuer?: string;
  expiresAt?: string;
  verifiedAt?: string;
}

export interface PublicShiftAvailability {
  shiftId: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  crossesMidnight: boolean;
  totalSeats: number | null;
  availableSeats: number | null;
  maskedReason?: "BANDS_MODE" | "UNDER_THREE_THRESHOLD" | "HIDDEN";
  status: "OPEN" | "LOW" | "WAITLIST" | "HIDDEN";
  zoneBreakdown: Array<{
    zone: string;
    total: number | null;
    available: number | null;
    status: "OPEN" | "LOW" | "WAITLIST" | "HIDDEN";
  }>;
  freeSeatIds?: string[];
}

export interface PublicPlanSummary {
  id: string;
  name: string;
  durationDays: number;
  billingMode: "FIXED_DAYS" | "CALENDAR_MONTH";
  seatType: "RESERVED" | "ROTATIONAL";
  shiftId: string | null;
  shiftIds: string[];
  shiftName: string | null;
  feePaise: number;
  registrationFeePaise: number;
  depositPaise: number;
  totalIntakePaise: number;
  maxPauseDays: number;
}

export interface PublicRoomCell {
  row: number;
  col: number;
  cellType: string;
  seatId?: string;
  seatCode?: string;
  zone?: string;
  seatType?: string;
  state: "FREE" | "OCCUPIED" | "HELD" | "BLOCKED" | string;
}

export interface PublicRoomPreview {
  id: string;
  name: string;
  floor: number;
  zone: string;
  rows: number;
  cols: number;
  cells: PublicRoomCell[];
}

export interface PublicFreeSeatOption {
  id: string;
  seatCode: string;
  zone: string;
  seatType: string;
}

export interface PublicBranchShowcase {
  libraryName: string;
  tenantSlug?: string;
  tenantCode: string;
  tenantVerified: boolean;
  bannerUrl?: string;
  logoUrl?: string;
  checkDate: string;
  isOpenNow: boolean;
  availabilityDeferred?: boolean;
  otpLiveReady: boolean;
  branch: {
    id: string;
    code: string;
    slug: string;
    name: string;
    publicStatus: PublicBranchStatus;
    reopeningDate?: string;
    selfAdmissionMode: SelfAdmissionMode;
    availabilityDisplay: AvailabilityDisplayMode;
    pendingAdmissionHours: number;
    publicBio: string;
    address: string;
    phone: string;
    whatsappNumber: string;
    mapUrl: string;
    openingHours: string;
    gstin: string;
    seatHoldMinutes: number;
    gracePeriodDays: number;
    refundPolicy: string;
    availableSeats: number | null;
    totalSeats: number | null;
    amenities: string[];
    safetyBadges: string[];
    safetySignals: PublicSafetySignal[];
    acousticZones: BranchAcousticZone[];
    publicRules: string[];
    photos: BranchPhoto[];
  };
  shiftAvailability: PublicShiftAvailability[];
  shiftsEnabled?: boolean;
  waitlistEnabled?: boolean;
  plans: PublicPlanSummary[];
  shifts: Array<{
    id: string;
    code: string;
    name: string;
    startTime: string;
    endTime: string;
    crossesMidnight: boolean;
  }>;
  rooms: PublicRoomPreview[];
  freeSeats?: PublicFreeSeatOption[];
  paymentOptions: {
    onlineEnabled: boolean;
    provider: "RAZORPAY" | "CASHFREE" | "SANDBOX";
    upiQrDirectEnabled: boolean;
    upiId: string;
  };
  branchDirectory: Array<{
    id: string;
    code: string;
    slug: string;
    name: string;
    address: string;
    availableSeats: number | null;
    totalSeats: number | null;
    availabilityBand: "OPEN" | "LOW" | "WAITLIST" | "HIDDEN";
    startingFeePaise: number | null;
    publicStatus: PublicBranchStatus;
  }>;
}

export function computeAvailabilityBand(
  available: number,
  total: number,
  mode: AvailabilityDisplayMode
): "OPEN" | "LOW" | "WAITLIST" | "HIDDEN" {
  if (mode === "HIDDEN") return "HIDDEN";
  if (available <= 0 || total <= 0) return "WAITLIST";
  const pct = (available / total) * 100;
  return pct <= 30 ? "LOW" : "OPEN";
}

export const UNAVAILABLE_PUBLIC_PAGE_MESSAGE = "This study library page is not available.";

export function findBranchAndRedirectBySlugOrCode(
  db: StudySpaceDatabase,
  slugOrCode: string
): {
  branch?: Branch;
  redirectToSlug?: string;
  ambiguous?: boolean;
} {
  const query = decodeURIComponent(slugOrCode || "").trim().toLowerCase();
  if (!query) return {};

  const activeBranches = (db.branches || []).filter((b) => b.isActive !== false);

  // 1. Globally unique public slug or primary branch ID
  const directByUnique =
    activeBranches.find((b) => (b.slug || "").trim().toLowerCase() === query) ||
    activeBranches.find((b) => b.id.toLowerCase() === query);

  if (directByUnique) {
    return { branch: directByUnique };
  }

  // 2. Active 12-month previousSlugs rename redirects (C10)
  const renamed = activeBranches.find((b) =>
    (b.previousSlugs || []).some(
      (p) => p.slug.toLowerCase() === query && isPreviousSlugActive(p.changedAt)
    )
  );
  if (renamed) {
    return {
      branch: renamed,
      redirectToSlug: (renamed.slug || renamed.code).toLowerCase(),
    };
  }

  // 3. Unambiguous branch code fallback (fail closed if multiple libraries share APX-01)
  const codeMatches = activeBranches.filter((b) => b.code.toLowerCase() === query);
  if (codeMatches.length === 1) {
    return { branch: codeMatches[0] };
  }
  if (codeMatches.length > 1) {
    return { ambiguous: true };
  }

  // 4. Unambiguous default-branch receiptPrefix fallback
  const prefixMatches = activeBranches.filter(
    (b) => b.isDefault && b.receiptPrefix.toLowerCase() === query
  );
  if (prefixMatches.length === 1) {
    return { branch: prefixMatches[0] };
  }
  if (prefixMatches.length > 1) {
    return { ambiguous: true };
  }

  return {};
}

function computeIsOpenNow(openingHours?: string): boolean {
  if (!openingHours) return true;
  const trimmed = openingHours.trim();
  if (/24\s*[x×*]\s*7|24\s*hours/i.test(trimmed)) return true;
  const parts = trimmed.split(/\s*[-–]\s*/);
  if (parts.length !== 2) return true;
  try {
    const startMin = parseTimeToMinutes(parts[0]);
    const endMin = parseTimeToMinutes(parts[1]);
    const nowIst = new Date(Date.now() + IST_OFFSET_MINUTES * 60_000);
    const curMin = nowIst.getUTCHours() * 60 + nowIst.getUTCMinutes();
    if (endMin <= startMin) {
      return curMin >= startMin || curMin <= endMin;
    }
    return curMin >= startMin && curMin <= endMin;
  } catch {
    return true;
  }
}

function filterStudentsForDate(
  students: Student[],
  tenantId: string,
  checkDate: string,
  todayIst: string
): Student[] {
  return students.filter((s) => {
    if (isSampleRecord(s)) return false;
    if ((s.tenantId || "tenant-apex") !== tenantId) return false;
    const m = s.activeMembership;
    if (!m) return false;
    if (checkDate > todayIst && m.endDate && m.endDate < checkDate) {
      return false;
    }
    return true;
  });
}

function isSeatFreeForTarget(params: {
  seat: Seat;
  students: Student[];
  shiftId: string | undefined;
  shifts: Shift[];
  activeHolds: ReturnType<typeof pruneExpiredHolds>;
  holderRef?: string;
}): { free: boolean; state: "FREE" | "OCCUPIED" | "HELD" | "BLOCKED" } {
  const { seat, students, shiftId, shifts, activeHolds, holderRef } = params;
  const derived = deriveSeatStatusForShift(seat, students, shiftId, shifts);
  if (derived.status === "BLOCKED") return { free: false, state: "BLOCKED" };
  if (derived.status !== "AVAILABLE") return { free: false, state: "OCCUPIED" };
  if (
    shiftId &&
    isSeatHeldForShift(activeHolds, seat.id, shiftId, holderRef)
  ) {
    return { free: false, state: "HELD" };
  }
  return { free: true, state: "FREE" };
}

export function resolvePublicBranchShowcase(params: {
  db: StudySpaceDatabase;
  slugOrCode: string;
  checkDate?: string;
  holderRef?: string;
  includeDraft?: boolean;
  includeAvailability?: boolean;
  includeSeatMapForOtp?: boolean;
}):
  | { ok: true; showcase: PublicBranchShowcase; redirectToSlug?: string }
  | { ok: false; statusCode: number; error: string; redirectToSlug?: string } {
  const {
    db,
    slugOrCode,
    holderRef,
    includeDraft,
    includeAvailability = true,
    includeSeatMapForOtp = false,
  } = params;
  const query = decodeURIComponent(slugOrCode || "").trim().toLowerCase();
  if (!query) {
    return { ok: false, statusCode: 404, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE };
  }

  const lookup = findBranchAndRedirectBySlugOrCode(db, query);
  const branch = lookup.branch;

  if (!branch) {
    return { ok: false, statusCode: 404, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE };
  }

  const tenant = (db.tenants || []).find((t) => t.id === branch.tenantId);
  if (tenant && tenant.status === "SUSPENDED") {
    return { ok: false, statusCode: 404, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE };
  }
  const modules = getTenantModules(db, branch.tenantId);
  if (!modules.publicPage) {
    return { ok: false, statusCode: 404, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE };
  }

  const publicStatus: PublicBranchStatus = branch.publicStatus || "PUBLISHED";
  if (publicStatus === "DRAFT" && !includeDraft) {
    return { ok: false, statusCode: 404, error: UNAVAILABLE_PUBLIC_PAGE_MESSAGE };
  }

  if (lookup.redirectToSlug) {
    return {
      ok: false,
      statusCode: 308,
      redirectToSlug: lookup.redirectToSlug,
      error: "Branch URL moved.",
    };
  }

  const todayIst = getTodayIstDateString();
  const checkDate =
    params.checkDate && /^\d{4}-\d{2}-\d{2}$/.test(params.checkDate)
      ? params.checkDate
      : todayIst;

  const appSettings = getStudentAppSettings(db, branch.tenantId);
  const extMeta = getTenantExtensionMeta(db, branch.tenantId);
  const activeHolds = pruneExpiredHolds(extMeta.seatHolds || []);
  const availabilityDisplay: AvailabilityDisplayMode =
    branch.availabilityDisplay || "BANDS";
  const otpLiveReady = isLiveOtpConfigured();

  const shiftsEnabled = modules.shifts;

  const shifts = sortShiftsChronologically(
    (db.shifts || []).filter(
      (s) =>
        s.isActive !== false &&
        (!s.tenantId || s.tenantId === branch.tenantId) &&
        (!s.branchId || s.branchId === branch.id)
    )
  );

  const plans = (db.plans || []).filter(
    (p) =>
      p.isActive !== false &&
      (!p.tenantId || p.tenantId === branch.tenantId) &&
      (!p.branchId || p.branchId === branch.id)
  );

  const branchSeats = (db.seats || []).filter(
    (s) =>
      s.isActive !== false &&
      (!s.tenantId || s.tenantId === branch.tenantId) &&
      (!s.branchId || s.branchId === branch.id)
  );

  const occupyingStudents = filterStudentsForDate(db.students || [], branch.tenantId, checkDate, todayIst);

  const rawOverallFreeSeats = branchSeats.filter(
    (seat) =>
      isSeatFreeForTarget({
        seat,
        students: occupyingStudents,
        shiftId: undefined,
        shifts,
        activeHolds,
        holderRef,
      }).free
  ).length;

  const shiftAvailability: PublicShiftAvailability[] =
    includeAvailability && shiftsEnabled
      ? shifts.map((shift) => {
        const zoneStats = new Map<string, { total: number; available: number }>();
        const freeSeatIds: string[] = [];

        for (const seat of branchSeats) {
          const zoneName = (seat.zone || "General Study Hall").trim();
          const entry = zoneStats.get(zoneName) || { total: 0, available: 0 };
          entry.total += 1;
          const check = isSeatFreeForTarget({
            seat,
            students: occupyingStudents,
            shiftId: shift.id,
            shifts,
            activeHolds,
            holderRef,
          });
          if (check.free) {
            entry.available += 1;
            freeSeatIds.push(seat.id);
          }
          zoneStats.set(zoneName, entry);
        }

        const rawAvailable = freeSeatIds.length;
        const totalSeats = branchSeats.length;
        const band = computeAvailabilityBand(rawAvailable, totalSeats, availabilityDisplay);
        const allowExactShift =
          includeSeatMapForOtp ||
          (availabilityDisplay === "EXACT" && rawAvailable >= 3);

        const maskedReason: PublicShiftAvailability["maskedReason"] =
          availabilityDisplay === "HIDDEN"
            ? "HIDDEN"
            : availabilityDisplay === "BANDS"
            ? "BANDS_MODE"
            : rawAvailable < 3 && !includeSeatMapForOtp
            ? "UNDER_THREE_THRESHOLD"
            : undefined;

        return {
          shiftId: shift.id,
          code: shift.code,
          name: shift.name,
          startTime: shift.startTime,
          endTime: shift.endTime,
          crossesMidnight: Boolean(shift.crossesMidnight),
          totalSeats: availabilityDisplay === "HIDDEN" && !includeSeatMapForOtp ? null : totalSeats,
          availableSeats: allowExactShift ? rawAvailable : null,
          ...(maskedReason ? { maskedReason } : {}),
          status: band,
          zoneBreakdown: Array.from(zoneStats.entries()).map(([zone, counts]) => {
            const zBand = computeAvailabilityBand(
              counts.available,
              counts.total,
              availabilityDisplay
            );
            const allowZoneExact =
              includeSeatMapForOtp ||
              (availabilityDisplay === "EXACT" && counts.available >= 3);
            return {
              zone,
              total: availabilityDisplay === "HIDDEN" && !includeSeatMapForOtp ? null : counts.total,
              available: allowZoneExact ? counts.available : null,
              status: zBand,
            };
          }),
          ...(includeSeatMapForOtp ? { freeSeatIds } : {}),
        };
      })
    : [];

  const planSummaries: PublicPlanSummary[] = plans
    .map((p: MembershipPlan) => {
      const charge = computePlanAdmissionCharge({ plan: p, startDate: checkDate });
      const regFee = charge.registrationFeePaise ?? 0;
      const dep = charge.depositPaise ?? 0;
      const normalizedShiftIds = shiftsEnabled
        ? Array.from(
            new Set([
              ...(Array.isArray(p.shiftIds) ? p.shiftIds : []),
              ...(p.shiftId ? [p.shiftId] : []),
            ].filter(Boolean))
          )
        : [];
      return {
        id: p.id,
        name: p.name,
        durationDays: p.durationDays,
        billingMode: (p.billingMode === "CALENDAR_MONTH" ? "CALENDAR_MONTH" : "FIXED_DAYS") as
          | "CALENDAR_MONTH"
          | "FIXED_DAYS",
        seatType: (p.seatType === "ROTATIONAL" ? "ROTATIONAL" : "RESERVED") as
          | "ROTATIONAL"
          | "RESERVED",
        shiftId: shiftsEnabled ? p.shiftId || normalizedShiftIds[0] || null : null,
        shiftIds: normalizedShiftIds,
        shiftName: shiftsEnabled ? p.shiftName || null : null,
        feePaise: charge.feePaise,
        registrationFeePaise: regFee,
        depositPaise: dep,
        totalIntakePaise: charge.feePaise + regFee + dep,
        maxPauseDays: p.maxPauseDays ?? 10,
      };
    })
    .sort((a, b) => a.feePaise - b.feePaise);

  const seatMap = new Map(branchSeats.map((s) => [s.id, s]));
  const primaryShiftId = shifts[0]?.id;

  // Build valid RoomLayouts across every active floor, synthesizing default grids
  // whenever saved layouts are absent or empty so the visual seat map always loads.
  const effectiveLayouts = (() => {
    if (!includeSeatMapForOtp || branchSeats.length === 0) return [];
    const savedValid = (db.roomLayouts || []).filter(
      (r) =>
        r.tenantId === branch.tenantId &&
        (!r.branchId || r.branchId === branch.id) &&
        r.cells.some((c) => c.cellType === "SEAT" && c.seatId && seatMap.has(c.seatId))
    );
    const floors = Array.from(
      new Set([...branchSeats.map((s) => s.floor), ...savedValid.map((r) => r.floor)])
    )
      .filter((f) => f >= 1)
      .sort((a, b) => a - b);

    const out: typeof savedValid = [];
    for (const floor of floors) {
      const floorRooms = savedValid
        .filter((r) => r.floor === floor)
        .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
      if (floorRooms.length > 0) {
        out.push(...floorRooms);
        const covered = new Set(
          floorRooms.flatMap((r) =>
            r.cells.filter((c) => c.cellType === "SEAT" && c.seatId).map((c) => c.seatId!)
          )
        );
        const missing = branchSeats.filter((s) => s.floor === floor && !covered.has(s.id));
        if (missing.length > 0) {
          out.push(deriveDefaultRoomLayoutFromSeats(missing, floor, branch.tenantId));
        }
      } else {
        const floorSeats = branchSeats.filter((s) => s.floor === floor);
        if (floorSeats.length > 0) {
          out.push(deriveDefaultRoomLayoutFromSeats(floorSeats, floor, branch.tenantId));
        }
      }
    }
    return out;
  })();

  const rooms: PublicRoomPreview[] = effectiveLayouts.map((r) => ({
    id: r.id,
    name: r.name,
    floor: r.floor,
    zone: r.zone || "",
    rows: r.rows,
    cols: r.cols,
    cells: r.cells.map((cell) => {
      if (cell.cellType !== "SEAT" || !cell.seatId) {
        return {
          row: cell.row,
          col: cell.col,
          cellType: cell.cellType,
          state: cell.cellType,
        };
      }
      const seat = seatMap.get(cell.seatId);
      if (!seat) {
        return {
          row: cell.row,
          col: cell.col,
          cellType: "SEAT",
          seatCode: cell.label || "",
          state: "BLOCKED",
        };
      }
      const res = isSeatFreeForTarget({
        seat,
        students: occupyingStudents,
        shiftId: primaryShiftId,
        shifts,
        activeHolds,
        holderRef,
      });
      return {
        row: cell.row,
        col: cell.col,
        cellType: "SEAT",
        seatId: seat.id,
        seatCode: seat.seatCode,
        zone: seat.zone || r.zone || "General Hall",
        seatType: seat.type,
        state: res.state,
      };
    }),
  }));

  // Derive acoustic zones from explicit config or room zone names
  const derivedZones: BranchAcousticZone[] =
    branch.acousticZones && branch.acousticZones.length > 0
      ? branch.acousticZones
      : Array.from(
          new Set(
            branchSeats
              .map((s) => s.zone?.trim())
              .filter((z): z is string => Boolean(z))
          )
        )
          .slice(0, 6)
          .map((name) => {
            const lower = name.toLowerCase();
            const mode: AcousticZoneMode =
              lower.includes("discuss") || lower.includes("group")
                ? "DISCUSSION"
                : lower.includes("video") || lower.includes("audio") || lower.includes("open")
                ? "AUDIO_EARPHONES"
                : "SILENT";
            return { name, mode };
          });

  const publishedSiblings = (db.branches || []).filter(
    (b) =>
      b.tenantId === branch.tenantId &&
      b.isActive !== false &&
      (b.publicStatus || "PUBLISHED") !== "DRAFT"
  );

  const branchDirectory =
    publishedSiblings.length >= 2
      ? publishedSiblings.map((sib) => {
          const sibSeats = (db.seats || []).filter(
            (s) =>
              s.isActive !== false &&
              (!s.tenantId || s.tenantId === sib.tenantId) &&
              s.branchId === sib.id
          );
          const sibFree = sibSeats.filter(
            (seat) =>
              deriveSeatStatusForShift(seat, occupyingStudents, undefined, shifts).status ===
              "AVAILABLE"
          ).length;
          const sibMode: AvailabilityDisplayMode = sib.availabilityDisplay || "BANDS";
          const sibBand = computeAvailabilityBand(sibFree, sibSeats.length, sibMode);
          const sibPlans = (db.plans || []).filter(
            (p) =>
              p.isActive !== false &&
              (!p.tenantId || p.tenantId === sib.tenantId) &&
              (!p.branchId || p.branchId === sib.id)
          );
          const minPlan =
            sibPlans.length > 0
              ? sibPlans.reduce((min, p) => {
                  const fee = computePlanAdmissionCharge({ plan: p, startDate: checkDate }).feePaise;
                  return fee < min ? fee : min;
                }, computePlanAdmissionCharge({ plan: sibPlans[0], startDate: checkDate }).feePaise)
              : null;

          return {
            id: sib.id,
            code: sib.code,
            slug: sib.slug || sib.code.toLowerCase(),
            name: sib.name,
            address: sib.address || "",
            availableSeats:
              sibMode === "EXACT" && sibFree >= 3 ? sibFree : null,
            totalSeats: sibMode === "HIDDEN" ? null : sibSeats.length,
            availabilityBand: sibBand,
            startingFeePaise: minPlan,
            publicStatus: sib.publicStatus || "PUBLISHED",
          };
        })
      : [];

  const configuredSelfMode: SelfAdmissionMode =
    branch.selfAdmissionMode ||
    (appSettings.paymentGateway.enabled ? "ONLINE_PAYMENT" : "PAY_AT_DESK");
  // Self-join works cleanly without OTP verification unless owner explicitly paused or chose ENQUIRY_ONLY
  const effectiveSelfAdmissionMode: SelfAdmissionMode = configuredSelfMode;

  const defaultAmenities =
    branch.amenities && branch.amenities.length > 0
      ? branch.amenities
      : BRANCH_AMENITIES.slice(0, 4).map((a) => a.id);

  // C8 + C9 + PP-S03: Only expose explicit owner-enabled safety signals (no auto-claimed CCTV, no unbuilt Safe-Walk, hide expired fire certs or 3x-reported signals).
  const rawSafetyIds = Array.isArray(branch.safetyBadges)
    ? branch.safetyBadges.filter((id) => id !== "SAFE_WALK")
    : [];

  const safetySignals: PublicSafetySignal[] = [];
  for (const id of rawSafetyIds) {
    const proof = branch.safetyProofs?.[id];
    if (proof?.hidden || (proof?.reportCount ?? 0) >= 3) continue;
    if (id === "FIRE_SAFETY" && proof?.expiresAt && proof.expiresAt < todayIst) continue;
    safetySignals.push({
      id,
      level: proof?.level || "OWNER_SAYS",
      ...(proof?.note ? { note: proof.note } : {}),
      ...(proof?.photoUrl ? { photoUrl: proof.photoUrl } : {}),
      ...(proof?.certNumber ? { certNumber: proof.certNumber } : {}),
      ...(proof?.issuer ? { issuer: proof.issuer } : {}),
      ...(proof?.expiresAt ? { expiresAt: proof.expiresAt } : {}),
      ...(proof?.verifiedAt ? { verifiedAt: proof.verifiedAt } : {}),
    });
  }

  // C7: Verified badge strictly requires confirmed owner phone + map pin.
  const tenantVerified = Boolean(
    branch.ownerPhoneVerified && (branch.mapPinConfirmed || Boolean(branch.mapUrl?.trim()))
  );

  const allowOverallExact =
    includeSeatMapForOtp ||
    (availabilityDisplay === "EXACT" && rawOverallFreeSeats >= 3);

  const normalizedBannerUrl = tenant?.bannerUrl
    ? normalizePublicImageUrl(tenant.bannerUrl)
    : "";
  const normalizedLogoUrl = tenant?.logoUrl
    ? normalizePublicImageUrl(tenant.logoUrl)
    : "";

  return {
    ok: true,
    showcase: {
      libraryName: appSettings.branding.displayName || tenant?.name || branch.name,
      tenantSlug: tenant?.slug || tenant?.code || tenant?.id || branch.receiptPrefix || branch.code,
      tenantCode: tenant?.code || branch.receiptPrefix || branch.code,
      tenantVerified,
      ...(normalizedBannerUrl ? { bannerUrl: normalizedBannerUrl } : {}),
      ...(normalizedLogoUrl ? { logoUrl: normalizedLogoUrl } : {}),
      checkDate,
      isOpenNow: computeIsOpenNow(branch.openingHours),
      ...(!includeAvailability ? { availabilityDeferred: true } : {}),
      otpLiveReady,
      branch: {
        id: branch.id,
        code: branch.code,
        slug: branch.slug || branch.code.toLowerCase(),
        name: branch.name,
        publicStatus,
        ...(branch.reopeningDate ? { reopeningDate: branch.reopeningDate } : {}),
        selfAdmissionMode: effectiveSelfAdmissionMode,
        availabilityDisplay,
        pendingAdmissionHours: branch.pendingAdmissionHours ?? 24,
        publicBio: branch.publicBio || "",
        address: branch.address || tenant?.address || "",
        phone: branch.phone || appSettings.branding.deskPhone || tenant?.phone || "",
        whatsappNumber:
          appSettings.branding.whatsappNumber ||
          branch.phone ||
          tenant?.phone ||
          "",
        mapUrl: branch.mapUrl || "",
        openingHours: branch.openingHours || "06:00 AM - 11:00 PM",
        gstin: branch.gstin || "",
        seatHoldMinutes: branch.seatHoldMinutes ?? 10,
        gracePeriodDays: branch.gracePeriodDays ?? 3,
        refundPolicy:
          branch.refundPolicy ||
          "Refundable security deposits are returned in full upon key/locker clearance and exit notice.",
        availableSeats: includeAvailability && allowOverallExact ? rawOverallFreeSeats : null,
        totalSeats:
          includeAvailability && availabilityDisplay !== "HIDDEN"
            ? branchSeats.length
            : null,
        amenities: defaultAmenities,
        safetyBadges: safetySignals.map((s) => s.id),
        safetySignals,
        acousticZones: derivedZones,
        publicRules:
          branch.publicRules && branch.publicRules.length > 0
            ? branch.publicRules
            : [
                "Phones must remain on silent mode inside reading zones.",
                "Food is restricted to the designated lunch/pantry area.",
                "Carry your Student App QR pass for daily gate check-in.",
              ],
        photos: branch.photos || [],
      },
      shiftAvailability,
      shiftsEnabled,
      waitlistEnabled: modules.waitlist,
      plans: planSummaries,
      shifts: shiftsEnabled
        ? shifts.map((s) => ({
            id: s.id,
            code: s.code,
            name: s.name,
            startTime: s.startTime,
            endTime: s.endTime,
            crossesMidnight: Boolean(s.crossesMidnight),
          }))
        : [],
      rooms,
      ...(includeSeatMapForOtp
        ? {
            freeSeats: branchSeats.map((s) => ({
              id: s.id,
              seatCode: s.seatCode,
              zone: (s.zone || "General Study Hall").trim(),
              seatType: s.type || "RESERVED",
            })),
          }
        : {}),
      paymentOptions: {
        onlineEnabled: Boolean(appSettings.paymentGateway.enabled),
        provider: appSettings.paymentGateway.provider || "SANDBOX",
        upiQrDirectEnabled: Boolean(appSettings.paymentGateway.upiQrDirectEnabled),
        upiId: appSettings.paymentGateway.upiId || "",
      },
      branchDirectory,
    },
  };
}
