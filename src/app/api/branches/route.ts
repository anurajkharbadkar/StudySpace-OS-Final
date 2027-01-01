import { NextResponse } from "next/server";
import { authorizeRequest, requireRole } from "@/lib/auth";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import type {
  AcousticZoneMode,
  AuditLog,
  AvailabilityDisplayMode,
  Branch,
  BranchAcousticZone,
  BranchPhoto,
  BranchSafetyProof,
  PublicBranchStatus,
  SafetyProofLevel,
  SelfAdmissionMode,
} from "@/types";
import {
  isPreviousSlugActive,
  normalizePublicImageUrl,
  validatePublicBranchSlug,
} from "@/lib/domain/public-branch-catalog";
import {
  allocateUniqueBranchSlug,
  checkBranchSlugCollision,
} from "@/lib/domain/tenant-identifiers";
import { checkBranchCreationQuota } from "@/lib/domain/subscription-plans";
import { getCashfreeConfig } from "@/lib/domain/cashfree";

const VALID_PUBLIC_STATUSES = new Set<PublicBranchStatus>(["PUBLISHED", "PAUSED", "DRAFT"]);
const VALID_AVAILABILITY_MODES = new Set<AvailabilityDisplayMode>(["BANDS", "EXACT", "HIDDEN"]);
const VALID_SAFETY_LEVELS = new Set<SafetyProofLevel>(["OWNER_SAYS", "PHOTO_SHOWN", "CHECKED"]);
const VALID_SELF_ADMISSION_MODES = new Set<SelfAdmissionMode>([
  "ENQUIRY_ONLY",
  "PAY_AT_DESK",
  "ONLINE_PAYMENT",
]);
const VALID_ACOUSTIC_MODES = new Set<AcousticZoneMode>([
  "SILENT",
  "AUDIO_EARPHONES",
  "DISCUSSION",
]);

function sanitizeSafetyProofs(
  input: unknown,
  options?: {
    isPlatformAdmin?: boolean;
    existingProofs?: Record<string, BranchSafetyProof>;
    allowedIds?: string[];
  }
): Record<string, BranchSafetyProof> | undefined {
  const existing = options?.existingProofs ?? {};
  const allowedSet = options?.allowedIds ? new Set(options.allowedIds) : null;
  const out: Record<string, BranchSafetyProof> = {};

  // Always preserve moderated/hidden flags even if a signal was toggled off.
  for (const [key, prev] of Object.entries(existing)) {
    if (prev && (prev.hidden || (prev.reportCount ?? 0) >= 3)) {
      out[key] = prev;
    }
  }

  if (input && typeof input === "object" && !Array.isArray(input)) {
    for (const [key, val] of Object.entries(input)) {
      const cleanKey = key.slice(0, 48);
      if (!cleanKey || !val || typeof val !== "object") continue;
      if (allowedSet && !allowedSet.has(cleanKey) && !out[cleanKey]) continue;

      const raw = val as Partial<BranchSafetyProof>;
      const prev = existing[cleanKey];
      const photoUrl = raw.photoUrl ? normalizePublicImageUrl(String(raw.photoUrl)) : "";
      const requestedLevel = VALID_SAFETY_LEVELS.has(raw.level as SafetyProofLevel)
        ? (raw.level as SafetyProofLevel)
        : undefined;

      // Only PLATFORM_ADMIN may mark or preserve CHECKED (when server-verified); owners get PHOTO_SHOWN or OWNER_SAYS.
      let level: SafetyProofLevel;
      if (options?.isPlatformAdmin && requestedLevel) {
        level = requestedLevel;
      } else if (prev?.level === "CHECKED") {
        level = "CHECKED";
      } else if (photoUrl) {
        level = "PHOTO_SHOWN";
      } else {
        level = "OWNER_SAYS";
      }

      out[cleanKey] = {
        level,
        ...(raw.note ? { note: String(raw.note).trim().slice(0, 140) } : {}),
        ...(photoUrl ? { photoUrl } : {}),
        ...(raw.certNumber ? { certNumber: String(raw.certNumber).trim().slice(0, 64) } : {}),
        ...(raw.issuer ? { issuer: String(raw.issuer).trim().slice(0, 80) } : {}),
        ...(raw.expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(raw.expiresAt) ? { expiresAt: raw.expiresAt } : {}),
        ...(prev?.verifiedAt
          ? { verifiedAt: prev.verifiedAt }
          : options?.isPlatformAdmin && raw.verifiedAt
          ? { verifiedAt: String(raw.verifiedAt).slice(0, 40) }
          : {}),
        ...(typeof prev?.reportCount === "number"
          ? { reportCount: prev.reportCount }
          : typeof raw.reportCount === "number"
          ? { reportCount: Math.max(0, Math.round(raw.reportCount)) }
          : {}),
        ...(prev?.hidden || raw.hidden ? { hidden: true } : {}),
      };
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeSafeUrl(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return trimmed.slice(0, 500);
    }
  } catch {
    return "";
  }
  return "";
}

function sanitizeStringList(input: unknown, maxItems = 20, maxLen = 140): string[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out = input
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim().slice(0, maxLen))
    .filter(Boolean);
  return Array.from(new Set(out)).slice(0, maxItems);
}

function sanitizeAcousticZones(input: unknown): BranchAcousticZone[] | undefined {
  if (!Array.isArray(input)) return undefined;
  return input
    .filter((z): z is { name?: string; mode?: string } => Boolean(z && typeof z === "object"))
    .map((z) => ({
      name: String(z.name || "").trim().slice(0, 60),
      mode: (VALID_ACOUSTIC_MODES.has(z.mode as AcousticZoneMode)
        ? z.mode
        : "SILENT") as AcousticZoneMode,
    }))
    .filter((z) => z.name.length > 0)
    .slice(0, 8);
}

function sanitizePhotos(input: unknown): BranchPhoto[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const clean: BranchPhoto[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const rawUrl = String((item as { url?: unknown }).url || "").trim();
    const caption = String((item as { caption?: unknown }).caption || "").trim().slice(0, 80);
    const url = normalizePublicImageUrl(rawUrl);
    if (url) {
      clean.push({ url, ...(caption ? { caption } : {}) });
    }
    if (clean.length >= 6) break;
  }
  return clean;
}

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status }
    );
  }
  const sec = auth.context;

  const db = await getDatabase();
  const branches = (db.branches ?? []).filter(
    (b) => b.tenantId === sec.tenantId
  );

  return NextResponse.json({
    success: true,
    tenantId: sec.tenantId,
    branches,
  });
}

export async function POST(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, ["LIBRARY_OWNER", "PLATFORM_ADMIN"]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Forbidden" },
      { status: roleCheck.status }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as {
      name?: string;
      code?: string;
      address?: string;
      phone?: string;
      receiptPrefix?: string;
      openingHours?: string;
      gracePeriodDays?: number;
      expiringWindowDays?: number;
      seatHoldMinutes?: number;
      gstin?: string;
      slug?: string;
      mapUrl?: string;
      publicStatus?: PublicBranchStatus;
      selfAdmissionMode?: SelfAdmissionMode;
      publicBio?: string;
      amenities?: string[];
      safetyBadges?: string[];
      acousticZones?: BranchAcousticZone[];
      publicRules?: string[];
      photos?: BranchPhoto[];
      refundPolicy?: string;
    } | null;

    const name = body?.name?.trim();
    const code = body?.code?.trim().toUpperCase();
    if (!name || !code) {
      return NextResponse.json(
        { error: "Branch name and code are required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const branches = db.branches ?? [];

    const duplicate = branches.find(
      (b) => b.tenantId === sec.tenantId && b.code.toUpperCase() === code
    );
    if (duplicate) {
      return NextResponse.json(
        { error: `Branch code '${code}' already exists for this library.` },
        { status: 409 }
      );
    }

    const tenant = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
    const enforceBranchQuota =
      sec.role !== "PLATFORM_ADMIN" &&
      (tenant?.subscriptionPlan === "BASIC" ||
        getCashfreeConfig().configured ||
        process.env.NODE_ENV !== "test");
    if (enforceBranchQuota) {
      const activeBranchesCount = branches.filter(
        (b) => b.tenantId === sec.tenantId && b.isActive !== false
      ).length;
      const quota = checkBranchCreationQuota({
        tier: tenant?.subscriptionPlan,
        activeBranchesCount,
      });
      if (!quota.allowed) {
        return NextResponse.json(
          { error: quota.reason, code: "PLAN_QUOTA_EXCEEDED" },
          { status: 402 }
        );
      }
    }

    let nextSlug: string | undefined;
    if (typeof body?.slug === "string" && body.slug.trim()) {
      const slugCheck = validatePublicBranchSlug(body.slug);
      if (!slugCheck.ok) {
        return NextResponse.json({ error: slugCheck.error }, { status: 400 });
      }
      nextSlug = slugCheck.slug;
      if (nextSlug && checkBranchSlugCollision(branches, nextSlug)) {
        return NextResponse.json(
          { error: `Public slug '${nextSlug}' is already in use by another branch.` },
          { status: 409 }
        );
      }
    } else {
      nextSlug = allocateUniqueBranchSlug({
        branches,
        tenantSlug: tenant?.slug || tenant?.name || tenant?.code || sec.tenantId,
        branchNameOrCode: name || code,
      });
    }

    const reopeningDate =
      typeof (body as { reopeningDate?: string })?.reopeningDate === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test((body as { reopeningDate?: string }).reopeningDate!)
        ? (body as { reopeningDate?: string }).reopeningDate
        : undefined;
    const availabilityDisplayRaw = (body as { availabilityDisplay?: AvailabilityDisplayMode })
      ?.availabilityDisplay;
    const availabilityDisplay: AvailabilityDisplayMode = VALID_AVAILABILITY_MODES.has(
      availabilityDisplayRaw as AvailabilityDisplayMode
    )
      ? (availabilityDisplayRaw as AvailabilityDisplayMode)
      : "BANDS";
    const pendingHoursRaw = Number(
      (body as { pendingAdmissionHours?: number })?.pendingAdmissionHours ?? 24
    );
    const pendingAdmissionHours =
      Number.isFinite(pendingHoursRaw) && pendingHoursRaw >= 1 && pendingHoursRaw <= 168
        ? Math.round(pendingHoursRaw)
        : 24;
    const cleanPostSafety = sanitizeStringList(body?.safetyBadges);
    const safetyProofs = sanitizeSafetyProofs(
      (body as { safetyProofs?: unknown })?.safetyProofs,
      {
        isPlatformAdmin: sec.role === "PLATFORM_ADMIN",
        allowedIds: cleanPostSafety,
      }
    );
    const ownerPhoneVerified = Boolean((body as { ownerPhoneVerified?: boolean })?.ownerPhoneVerified);
    const mapPinConfirmed =
      Boolean((body as { mapPinConfirmed?: boolean })?.mapPinConfirmed) ||
      Boolean(body?.mapUrl && sanitizeSafeUrl(body.mapUrl));
    const safetyAccuracyConfirmedAt =
      typeof (body as { safetyAccuracyConfirmedAt?: string })?.safetyAccuracyConfirmedAt === "string"
        ? (body as { safetyAccuracyConfirmedAt?: string }).safetyAccuracyConfirmedAt
        : undefined;

    const created: Branch = {
      id: `branch-${sec.tenantId}-${Date.now()}`,
      tenantId: sec.tenantId,
      name,
      code,
      ...(nextSlug ? { slug: nextSlug } : {}),
      publicStatus: VALID_PUBLIC_STATUSES.has(body?.publicStatus as PublicBranchStatus)
        ? body!.publicStatus
        : "PUBLISHED",
      ...(reopeningDate ? { reopeningDate } : {}),
      selfAdmissionMode: VALID_SELF_ADMISSION_MODES.has(body?.selfAdmissionMode as SelfAdmissionMode)
        ? body!.selfAdmissionMode
        : "PAY_AT_DESK",
      availabilityDisplay,
      pendingAdmissionHours,
      ...(ownerPhoneVerified ? { ownerPhoneVerified } : {}),
      ...(mapPinConfirmed ? { mapPinConfirmed } : {}),
      ...(safetyAccuracyConfirmedAt ? { safetyAccuracyConfirmedAt } : {}),
      ...(safetyProofs ? { safetyProofs } : {}),
      ...(body?.publicBio?.trim() ? { publicBio: body.publicBio.trim().slice(0, 320) } : {}),
      address: body?.address?.trim() || "",
      phone: body?.phone?.trim() || "",
      ...(body?.mapUrl ? { mapUrl: sanitizeSafeUrl(body.mapUrl) } : {}),
      ...(sanitizeStringList(body?.amenities)?.length ? { amenities: sanitizeStringList(body?.amenities) } : {}),
      ...(sanitizeStringList(body?.safetyBadges)?.length
        ? { safetyBadges: sanitizeStringList(body?.safetyBadges) }
        : {}),
      ...(sanitizeAcousticZones(body?.acousticZones)?.length
        ? { acousticZones: sanitizeAcousticZones(body?.acousticZones) }
        : {}),
      ...(sanitizeStringList(body?.publicRules, 15, 220)?.length
        ? { publicRules: sanitizeStringList(body?.publicRules, 15, 220) }
        : {}),
      ...(sanitizePhotos(body?.photos)?.length ? { photos: sanitizePhotos(body?.photos) } : {}),
      openingHours: body?.openingHours?.trim() || "06:00 AM - 11:00 PM",
      receiptPrefix: body?.receiptPrefix?.trim().toUpperCase() || code,
      gstin: body?.gstin?.trim() || "",
      ...(body?.refundPolicy?.trim() ? { refundPolicy: body.refundPolicy.trim().slice(0, 500) } : {}),
      gracePeriodDays: Number(body?.gracePeriodDays ?? 3),
      expiringWindowDays: Number(body?.expiringWindowDays ?? 7),
      seatHoldMinutes: Number(body?.seatHoldMinutes ?? 10),
      isDefault: branches.filter((b) => b.tenantId === sec.tenantId).length === 0,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    db.branches = [...branches, created];

    const auditEntry: AuditLog = {
      id: `aud-branch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: created.id,
      details: `Created branch ${created.name} (${created.code})`,
      afterState: { branchId: created.id, code: created.code },
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json(
      { success: true, branch: created },
      { status: 201 }
    );
  });
}

export async function PATCH(request: Request) {
  const auth = await authorizeRequest(request, "SETTINGS_MODIFY");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const sec = auth.context;
  const roleCheck = requireRole(sec, ["LIBRARY_OWNER", "PLATFORM_ADMIN"]);
  if (!roleCheck.authorized) {
    return NextResponse.json(
      { error: roleCheck.error ?? "Forbidden" },
      { status: roleCheck.status }
    );
  }

  return withRouteMutex(async () => {
    const body = (await request.json().catch(() => null)) as Partial<Branch> & {
      id?: string;
    } | null;

    if (!body?.id) {
      return NextResponse.json(
        { error: "Branch id is required." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const branches = db.branches ?? [];
    const idx = branches.findIndex(
      (b) => b.id === body.id && b.tenantId === sec.tenantId
    );
    if (idx === -1) {
      return NextResponse.json(
        { error: "Branch not found for this library." },
        { status: 404 }
      );
    }

    const before = branches[idx];
    const gracePeriodDays =
      body.gracePeriodDays !== undefined
        ? Number(body.gracePeriodDays)
        : before.gracePeriodDays;
    const expiringWindowDays =
      body.expiringWindowDays !== undefined
        ? Number(body.expiringWindowDays)
        : before.expiringWindowDays;
    const seatHoldMinutes =
      body.seatHoldMinutes !== undefined
        ? Number(body.seatHoldMinutes)
        : before.seatHoldMinutes;

    if (
      !Number.isFinite(gracePeriodDays) ||
      gracePeriodDays < 0 ||
      !Number.isFinite(expiringWindowDays) ||
      expiringWindowDays < 0 ||
      !Number.isFinite(seatHoldMinutes) ||
      seatHoldMinutes < 1
    ) {
      return NextResponse.json(
        { error: "Grace days, expiring window, and seat hold minutes must be valid non-negative numbers." },
        { status: 400 }
      );
    }

    const nextAmenities = body.amenities !== undefined ? sanitizeStringList(body.amenities) : before.amenities;
    const nextSafety = body.safetyBadges !== undefined ? sanitizeStringList(body.safetyBadges) : before.safetyBadges;
    const nextAcoustic = body.acousticZones !== undefined ? sanitizeAcousticZones(body.acousticZones) : before.acousticZones;
    const nextRules = body.publicRules !== undefined ? sanitizeStringList(body.publicRules, 15, 220) : before.publicRules;
    const nextPhotos = body.photos !== undefined ? sanitizePhotos(body.photos) : before.photos;

    const tenantForSlug = (db.tenants ?? []).find((t) => t.id === sec.tenantId);
    let nextSlug = before.slug;
    if (body.slug !== undefined) {
      if (body.slug.trim()) {
        const slugCheck = validatePublicBranchSlug(body.slug);
        if (!slugCheck.ok) {
          return NextResponse.json({ error: slugCheck.error }, { status: 400 });
        }
        nextSlug = slugCheck.slug;
      } else {
        nextSlug = allocateUniqueBranchSlug({
          branches,
          tenantSlug:
            tenantForSlug?.slug || tenantForSlug?.name || tenantForSlug?.code || sec.tenantId,
          branchNameOrCode: body.name?.trim() || before.name || before.code,
          ignoreBranchId: before.id,
        });
      }
    } else if (!nextSlug) {
      nextSlug = allocateUniqueBranchSlug({
        branches,
        tenantSlug:
          tenantForSlug?.slug || tenantForSlug?.name || tenantForSlug?.code || sec.tenantId,
        branchNameOrCode: body.name?.trim() || before.name || before.code,
        ignoreBranchId: before.id,
      });
    }

    if (nextSlug && checkBranchSlugCollision(branches, nextSlug, before.id)) {
      return NextResponse.json(
        { error: `Public slug '${nextSlug}' is already in use by another branch.` },
        { status: 409 }
      );
    }

    // Track old slug for 12-month redirect when renamed (C10)
    const activePrevSlugs = (before.previousSlugs || []).filter((p) =>
      isPreviousSlugActive(p.changedAt)
    );
    const nextPreviousSlugs =
      before.slug && nextSlug && before.slug.toLowerCase() !== nextSlug.toLowerCase()
        ? [
            { slug: before.slug.toLowerCase(), changedAt: new Date().toISOString() },
            ...activePrevSlugs.filter((p) => p.slug.toLowerCase() !== nextSlug!.toLowerCase()),
          ].slice(0, 5)
        : activePrevSlugs;

    const nextPendingHours =
      body.pendingAdmissionHours !== undefined
        ? Math.min(168, Math.max(1, Math.round(Number(body.pendingAdmissionHours) || 24)))
        : before.pendingAdmissionHours;
    const nextReopeningDate =
      body.reopeningDate !== undefined
        ? /^\d{4}-\d{2}-\d{2}$/.test(body.reopeningDate)
          ? body.reopeningDate
          : undefined
        : before.reopeningDate;
    const nextAvailabilityDisplay: AvailabilityDisplayMode | undefined =
      body.availabilityDisplay && VALID_AVAILABILITY_MODES.has(body.availabilityDisplay)
        ? body.availabilityDisplay
        : before.availabilityDisplay;
    const nextSafetyProofs =
      body.safetyProofs !== undefined || body.safetyBadges !== undefined
        ? sanitizeSafetyProofs(
            body.safetyProofs !== undefined ? body.safetyProofs : before.safetyProofs,
            {
              isPlatformAdmin: sec.role === "PLATFORM_ADMIN",
              existingProofs: before.safetyProofs,
              allowedIds: nextSafety,
            }
          )
        : before.safetyProofs;

    const updated: Branch = {
      ...before,
      name: body.name?.trim() || before.name,
      ...(nextSlug ? { slug: nextSlug } : { slug: undefined }),
      previousSlugs: nextPreviousSlugs.length > 0 ? nextPreviousSlugs : undefined,
      publicStatus:
        body.publicStatus && VALID_PUBLIC_STATUSES.has(body.publicStatus)
          ? body.publicStatus
          : before.publicStatus,
      reopeningDate: nextReopeningDate,
      selfAdmissionMode:
        body.selfAdmissionMode && VALID_SELF_ADMISSION_MODES.has(body.selfAdmissionMode)
          ? body.selfAdmissionMode
          : before.selfAdmissionMode,
      availabilityDisplay: nextAvailabilityDisplay,
      pendingAdmissionHours: nextPendingHours,
      ownerPhoneVerified:
        body.ownerPhoneVerified !== undefined
          ? Boolean(body.ownerPhoneVerified)
          : before.ownerPhoneVerified,
      mapPinConfirmed:
        body.mapPinConfirmed !== undefined
          ? Boolean(body.mapPinConfirmed)
          : before.mapPinConfirmed,
      safetyAccuracyConfirmedAt:
        body.safetyAccuracyConfirmedAt !== undefined
          ? body.safetyAccuracyConfirmedAt
          : before.safetyAccuracyConfirmedAt,
      safetyProofs: nextSafetyProofs,
      publicBio: body.publicBio !== undefined ? body.publicBio.trim().slice(0, 320) : before.publicBio,
      address: body.address !== undefined ? body.address.trim() : before.address,
      phone: body.phone !== undefined ? body.phone.trim() : before.phone,
      mapUrl: body.mapUrl !== undefined ? sanitizeSafeUrl(body.mapUrl) : before.mapUrl,
      amenities: nextAmenities,
      safetyBadges: nextSafety,
      acousticZones: nextAcoustic,
      publicRules: nextRules,
      photos: nextPhotos,
      openingHours: body.openingHours ?? before.openingHours,
      receiptPrefix: body.receiptPrefix?.trim().toUpperCase() || before.receiptPrefix,
      receiptFooter: body.receiptFooter ?? before.receiptFooter,
      refundPolicy: body.refundPolicy !== undefined ? body.refundPolicy.trim().slice(0, 500) : before.refundPolicy,
      gstin: body.gstin ?? before.gstin,
      gracePeriodDays,
      expiringWindowDays,
      seatHoldMinutes,
      isDefault: body.isDefault === true ? true : before.isDefault,
      isActive: body.isActive ?? before.isActive,
    };

    if (body.isDefault === true) {
      for (let i = 0; i < branches.length; i++) {
        if (branches[i].tenantId === sec.tenantId && branches[i].id !== updated.id) {
          branches[i] = { ...branches[i], isDefault: false };
        }
      }
      updated.isActive = true;
    }

    branches[idx] = updated;
    db.branches = branches;

    const auditEntry: AuditLog = {
      id: `aud-branch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: sec.tenantId,
      actorId: sec.userId,
      actorName: sec.userName,
      actorRole: sec.role,
      action: "SETTINGS_UPDATE",
      entityType: "TENANT",
      entityId: updated.id,
      details: `Updated branch ${updated.name} (${updated.code})`,
      beforeState: {
        name: before.name,
        gracePeriodDays: before.gracePeriodDays,
        receiptPrefix: before.receiptPrefix,
      },
      afterState: {
        name: updated.name,
        gracePeriodDays: updated.gracePeriodDays,
        receiptPrefix: updated.receiptPrefix,
      },
      timestamp: new Date().toISOString(),
    };
    db.auditLogs = [auditEntry, ...(db.auditLogs ?? [])];
    await saveDatabase(db);

    return NextResponse.json({ success: true, branch: updated });
  });
}
