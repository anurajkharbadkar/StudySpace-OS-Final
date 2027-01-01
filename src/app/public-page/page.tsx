"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Camera,
  Copy,
  ExternalLink,
  Globe,
  Plus,
  Printer,
  QrCode,
  Save,
  Trash2,
} from "lucide-react";
import { useStudySpace } from "@/context/StudySpaceContext";
import { useRegisterMobileActions } from "@/context/TopbarActionsContext";
import { AccessRestrictedCard } from "@/components/ui/AccessRestrictedCard";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Dropdown } from "@/components/ui/Dropdown";
import { DriveMediaInput } from "@/components/ui/DriveMediaInput";
import { MapLocationPicker } from "@/components/ui/MapLocationPicker";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  BRANCH_AMENITIES,
  BRANCH_SAFETY_BADGES,
  normalizePublicImageUrl,
} from "@/lib/domain/public-branch-catalog";
import { renderQrSvg } from "@/lib/domain/qr-svg";
import type {
  AcousticZoneMode,
  AvailabilityDisplayMode,
  Branch,
  BranchAcousticZone,
  PublicBranchStatus,
  SelfAdmissionMode,
} from "@/types";

type PublicTab = "visibility" | "media" | "safety";
type QrTarget = "SHOWCASE" | "JOIN" | "ENQUIRE";

const PUBLIC_STATUS_OPTIONS: Array<{ value: PublicBranchStatus; label: string }> = [
  { value: "PUBLISHED", label: "Published (Live online)" },
  { value: "PAUSED", label: "Paused (Waitlist & Enquiry only)" },
  { value: "DRAFT", label: "Draft (Hidden from public)" },
];

const SELF_ADMISSION_OPTIONS: Array<{ value: SelfAdmissionMode; label: string }> = [
  { value: "ONLINE_PAYMENT", label: "Online Payment / UPI / Pay at Desk" },
  { value: "PAY_AT_DESK", label: "Pay at Desk (Temporary Hold)" },
  { value: "ENQUIRY_ONLY", label: "Enquiry Only (No self-join)" },
];

const AVAILABILITY_OPTIONS: Array<{ value: AvailabilityDisplayMode; label: string }> = [
  { value: "BANDS", label: "Bands (Available / Few left / Waitlist)" },
  { value: "EXACT", label: "Exact counts when 3+ seats free" },
  { value: "HIDDEN", label: "Hidden (Ask the desk)" },
];

const ACOUSTIC_OPTIONS: Array<{ value: AcousticZoneMode; label: string }> = [
  { value: "SILENT", label: "Silent (Strict Pin-Drop)" },
  { value: "AUDIO_EARPHONES", label: "Earphones / Video Allowed" },
  { value: "DISCUSSION", label: "Group Discussion Allowed" },
];

function PublicPageManagerInner() {
  const searchParams = useSearchParams();
  const queryBranchId = searchParams.get("branchId") || "";

  const {
    branches,
    currentBranchId,
    currentTenantId,
    currentRole,
    tenantMeta,
    sessionUser,
    isAuthReady,
    hasUserPermission,
    refreshBranches,
    showToast,
  } = useStudySpace();

  const authReady = isAuthReady !== false;
  const isPlatformAdmin =
    authReady && sessionUser?.canonicalRole === "PLATFORM_ADMIN";
  const canModify = hasUserPermission("SETTINGS_MODIFY");

  const activeBranches = useMemo(
    () => branches.filter((b) => b.isActive !== false),
    [branches]
  );

  const resolvedDefaultBranchId = useMemo(() => {
    if (queryBranchId && activeBranches.some((b) => b.id === queryBranchId)) {
      return queryBranchId;
    }
    if (
      currentBranchId &&
      currentBranchId !== "ALL" &&
      activeBranches.some((b) => b.id === currentBranchId)
    ) {
      return currentBranchId;
    }
    return (
      activeBranches.find((b) => b.isDefault)?.id ||
      activeBranches[0]?.id ||
      ""
    );
  }, [queryBranchId, currentBranchId, activeBranches]);

  const [selectedBranchId, setSelectedBranchId] = useState(resolvedDefaultBranchId);
  useEffect(() => {
    if (!selectedBranchId && resolvedDefaultBranchId) {
      setSelectedBranchId(resolvedDefaultBranchId);
    }
  }, [selectedBranchId, resolvedDefaultBranchId]);

  const branch: Branch | undefined =
    activeBranches.find((b) => b.id === selectedBranchId) || activeBranches[0];

  const [activeTab, setActiveTab] = useState<PublicTab>("visibility");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [failedPreviewUrls, setFailedPreviewUrls] = useState<Record<string, boolean>>({});
  const [qrDrawerOpen, setQrDrawerOpen] = useState(false);
  const [qrTarget, setQrTarget] = useState<QrTarget>("SHOWCASE");
  const [qrSvg, setQrSvg] = useState("");

  useRegisterMobileActions(
    {
      hideMobileSearch: true,
      menuItems: [
        {
          id: "public-page-qr",
          label: "Gate & Join QR",
          icon: QrCode,
          onClick: () => {
            setQrTarget("SHOWCASE");
            setQrDrawerOpen(true);
          },
        },
        ...(branch
          ? [
              {
                id: "public-page-live",
                label: "View Live Page",
                icon: ExternalLink,
                onClick: () =>
                  window.open(
                    `/b/${encodeURIComponent((branch.slug || branch.code || "main").trim().toLowerCase())}`,
                    "_blank",
                    "noopener,noreferrer"
                  ),
              },
            ]
          : []),
      ],
    },
    [branch]
  );

  // Form fields for selected branch's Public Page
  const [publicStatus, setPublicStatus] = useState<PublicBranchStatus>("PUBLISHED");
  const [reopeningDate, setReopeningDate] = useState("");
  const [selfAdmissionMode, setSelfAdmissionMode] =
    useState<SelfAdmissionMode>("ONLINE_PAYMENT");
  const [availabilityDisplay, setAvailabilityDisplay] =
    useState<AvailabilityDisplayMode>("BANDS");
  const [pendingAdmissionHours, setPendingAdmissionHours] = useState("24");
  const [ownerPhoneVerified, setOwnerPhoneVerified] = useState(false);
  const [mapPinConfirmed, setMapPinConfirmed] = useState(false);
  const [mapUrl, setMapUrl] = useState("");
  const [publicBio, setPublicBio] = useState("");

  const [amenities, setAmenities] = useState<string[]>([]);
  const [acousticZones, setAcousticZones] = useState<BranchAcousticZone[]>([]);
  const [photos, setPhotos] = useState<Array<{ url: string; caption: string }>>([
    { url: "", caption: "" },
  ]);

  const [safetyBadges, setSafetyBadges] = useState<string[]>([]);
  const [safetyProofInputs, setSafetyProofInputs] = useState<
    Record<string, { note: string; photoUrl: string }>
  >({});
  const [fireCertNumber, setFireCertNumber] = useState("");
  const [fireCertExpiry, setFireCertExpiry] = useState("");
  const [safetyAccuracyConfirmed, setSafetyAccuracyConfirmed] = useState(false);
  const [publicRulesText, setPublicRulesText] = useState("");
  const [refundPolicy, setRefundPolicy] = useState("");

  const syncFromBranch = useCallback((b: Branch) => {
    setPublicStatus(b.publicStatus || "PUBLISHED");
    setReopeningDate(b.reopeningDate || "");
    setSelfAdmissionMode(b.selfAdmissionMode || "ONLINE_PAYMENT");
    setAvailabilityDisplay(b.availabilityDisplay || "BANDS");
    setPendingAdmissionHours(String(b.pendingAdmissionHours ?? 24));
    setOwnerPhoneVerified(Boolean(b.ownerPhoneVerified));
    setMapPinConfirmed(Boolean(b.mapPinConfirmed));
    setMapUrl(b.mapUrl || "");
    setPublicBio(b.publicBio || "");
    setAmenities(b.amenities || []);
    setAcousticZones((b.acousticZones || []).map((z) => ({ ...z })));

    const existingPhotos = (b.photos || []).map((p) => ({
      url: p.url || "",
      caption: p.caption || "",
    }));
    setPhotos(existingPhotos.length > 0 ? existingPhotos : [{ url: "", caption: "" }]);

    const cleanBadges = (b.safetyBadges || []).filter((id) => id !== "SAFE_WALK");
    setSafetyBadges(cleanBadges);
    const proofMap: Record<string, { note: string; photoUrl: string }> = {};
    for (const id of cleanBadges) {
      const p = b.safetyProofs?.[id];
      proofMap[id] = { note: p?.note || "", photoUrl: p?.photoUrl || "" };
    }
    setSafetyProofInputs(proofMap);
    const fireProof = b.safetyProofs?.FIRE_SAFETY;
    setFireCertNumber(fireProof?.certNumber || "");
    setFireCertExpiry(fireProof?.expiresAt || "");
    setSafetyAccuracyConfirmed(Boolean(b.safetyAccuracyConfirmedAt));
    setPublicRulesText((b.publicRules || []).join("\n"));
    setRefundPolicy(b.refundPolicy || "");
    setFormError(null);
    setFailedPreviewUrls({});
  }, []);

  useEffect(() => {
    if (branch) syncFromBranch(branch);
  }, [branch, syncFromBranch]);

  const branchSlug = (branch?.slug || branch?.code || "main")
    .trim()
    .toLowerCase();
  const showcasePath = `/b/${encodeURIComponent(branchSlug)}`;
  const joinPath = `/b/${encodeURIComponent(branchSlug)}/join`;
  const hubSlug = (tenantMeta?.slug || tenantMeta?.code || "").trim().toLowerCase();
  const hubPath = hubSlug ? `/c/${encodeURIComponent(hubSlug)}` : "";

  useEffect(() => {
    if (!qrDrawerOpen || !branch) {
      setQrSvg("");
      return;
    }
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const path =
      qrTarget === "JOIN"
        ? `/b/${encodeURIComponent(branchSlug)}/join?source=qr_poster`
        : qrTarget === "ENQUIRE"
        ? `/b/${encodeURIComponent(branchSlug)}/enquire?source=qr_gate`
        : `/b/${encodeURIComponent(branchSlug)}?source=qr_poster`;

    let active = true;
    renderQrSvg(`${origin}${path}`, { width: 210 })
      .then((svg) => {
        if (active) setQrSvg(svg);
      })
      .catch(() => {
        if (active) setQrSvg("");
      });
    return () => {
      active = false;
    };
  }, [qrDrawerOpen, qrTarget, branch, branchSlug]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branch) return;
    setFormError(null);

    if (safetyBadges.length > 0 && !safetyAccuracyConfirmed) {
      setActiveTab("safety");
      setFormError(
        "Please confirm the safety accuracy statement on the Safety & Rules tab before saving."
      );
      return;
    }

    const parsedPhotos: Array<{ url: string; caption?: string }> = [];
    for (const item of photos.slice(0, 6)) {
      const rawUrl = item.url.trim();
      if (!rawUrl) continue;
      const normalized = normalizePublicImageUrl(rawUrl);
      if (!normalized) {
        setActiveTab("media");
        setFormError(
          `Invalid photo link: "${rawUrl}". Use a Google Drive link or https:// image URL.`
        );
        return;
      }
      const caption = item.caption.trim().slice(0, 80);
      parsedPhotos.push({ url: normalized, ...(caption ? { caption } : {}) });
    }

    const nextProofs: Branch["safetyProofs"] = {};
    for (const id of safetyBadges) {
      const existing = branch.safetyProofs?.[id];
      const proofInput = safetyProofInputs[id];
      const rawProofUrl = (proofInput?.photoUrl || "").trim();
      let normalizedProofUrl = "";
      if (rawProofUrl) {
        normalizedProofUrl = normalizePublicImageUrl(rawProofUrl);
        if (!normalizedProofUrl) {
          setActiveTab("safety");
          setFormError(`Invalid safety proof image link for ${id}.`);
          return;
        }
      }
      const note = (proofInput?.note || "").trim().slice(0, 140);
      const level =
        existing?.level === "CHECKED"
          ? "CHECKED"
          : normalizedProofUrl
          ? "PHOTO_SHOWN"
          : "OWNER_SAYS";

      nextProofs[id] = {
        ...(existing || {}),
        level,
        ...(note ? { note } : {}),
        ...(normalizedProofUrl ? { photoUrl: normalizedProofUrl } : { photoUrl: undefined }),
        ...(id === "FIRE_SAFETY" && fireCertNumber.trim()
          ? { certNumber: fireCertNumber.trim() }
          : {}),
        ...(id === "FIRE_SAFETY" && fireCertExpiry.trim()
          ? { expiresAt: fireCertExpiry.trim() }
          : {}),
      };
    }

    const cleanedZones = acousticZones
      .map((z) => ({ name: z.name.trim().slice(0, 60), mode: z.mode }))
      .filter((z) => z.name.length > 0)
      .slice(0, 8);

    const parsedRules = publicRulesText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const res = await fetch("/api/branches", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-tenant-id": currentTenantId,
          "x-user-role": currentRole,
        },
        body: JSON.stringify({
          id: branch.id,
          publicStatus,
          reopeningDate:
            publicStatus === "PAUSED" ? reopeningDate.trim() || undefined : undefined,
          selfAdmissionMode,
          availabilityDisplay,
          pendingAdmissionHours: Number(pendingAdmissionHours || 24),
          ownerPhoneVerified,
          mapPinConfirmed,
          safetyAccuracyConfirmedAt: safetyAccuracyConfirmed
            ? branch.safetyAccuracyConfirmedAt || new Date().toISOString()
            : undefined,
          safetyProofs: nextProofs,
          publicBio: publicBio.trim(),
          mapUrl: mapUrl.trim(),
          amenities,
          safetyBadges,
          acousticZones: cleanedZones,
          publicRules: parsedRules,
          refundPolicy: refundPolicy.trim(),
          photos: parsedPhotos,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setFormError(data.error || "Unable to save public page settings.");
        return;
      }
      await refreshBranches();
      showToast(`Saved public page settings for ${branch.name}.`, "success");
    } catch {
      setFormError("Network error while saving public page settings.");
    } finally {
      setSaving(false);
    }
  };

  if (isPlatformAdmin) {
    return (
      <AccessRestrictedCard
        title="Access Restricted"
        description="Public branch pages belong to individual library tenants."
        backHref="/settings"
        backLabel="Open Settings"
      />
    );
  }

  if (authReady && !canModify) {
    return (
      <AccessRestrictedCard
        title="Library Website Access Restricted"
        description="You need Settings permission to configure the library website and self-join form."
      />
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <div data-guide="public-page-header">
      <PageHeader
        title="Library Website"
        subtitle="Manage your branch website, self-join form, photos, safety signals, and QR posters."
        hideOnMobile
        actions={
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setQrTarget("SHOWCASE");
                setQrDrawerOpen(true);
              }}
            >
              <QrCode className="w-4 h-4 text-accent" />
              <span>Gate &amp; Join QR</span>
            </Button>
            <Link
              href={showcasePath}
              target="_blank"
              className={buttonClasses({ variant: "primary" })}
            >
              <ExternalLink className="w-4 h-4" />
              <span>View Live Page</span>
            </Link>
          </div>
        }
      />
      </div>

      {branch && (
        <>
          {/* Quick URL, Branch Switcher & Hub Bar */}
          <Section variant="card" className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Globe className="w-4 h-4 text-accent shrink-0" />
                {activeBranches.length > 1 ? (
                  <div className="min-w-48">
                    <Dropdown
                      triggerVariant="field"
                      size="sm"
                      ariaLabel="Select branch"
                      value={branch.id}
                      onChange={(v) => setSelectedBranchId(v)}
                      options={activeBranches.map((b) => ({
                        value: b.id,
                        label: `${b.name} (${b.code})`,
                      }))}
                    />
                  </div>
                ) : (
                  <span className="text-caption font-semibold text-fg">{branch.name}</span>
                )}
                <Badge
                  variant={
                    publicStatus === "PUBLISHED"
                      ? "active"
                      : publicStatus === "PAUSED"
                      ? "expiring"
                      : "neutral"
                  }
                  dot
                >
                  {publicStatus === "PUBLISHED"
                    ? "Published"
                    : publicStatus === "PAUSED"
                    ? "Paused"
                    : "Draft"}
                </Badge>
              </div>
              <p className="text-caption text-fg-3 font-mono truncate">
                {showcasePath} | {joinPath}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href={joinPath}
                target="_blank"
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Preview Self-Join</span>
              </Link>
              {hubPath && activeBranches.length >= 2 && (
                <Link
                  href={hubPath}
                  target="_blank"
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                >
                  <span>All Branches Hub</span>
                </Link>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const origin = typeof window !== "undefined" ? window.location.origin : "";
                  void navigator.clipboard.writeText(`${origin}${showcasePath}`);
                  showToast("Public page URL copied.", "success");
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </Button>
            </div>
          </Section>

          {/* Clean Section Tabs */}
          <div className="border-b border-line">
            <SegmentedControl
              variant="underline"
              ariaLabel="Public page sections"
              value={activeTab}
              onChange={(v) => setActiveTab(v as PublicTab)}
              options={[
                { value: "visibility", label: "Visibility & Access" },
                { value: "media", label: "Photos & Amenities" },
                { value: "safety", label: "Safety & Rules" },
              ]}
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3.5 rounded-control bg-bad-bg border border-bad/30 text-bad text-caption font-semibold"
            >
              {formError}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-5 text-caption">
            {activeTab === "visibility" && (
              <Section variant="card" className="p-5 sm:p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-fg mb-1">
                      Page Visibility
                    </label>
                    <Dropdown
                      triggerVariant="field"
                      fullWidth
                      value={publicStatus}
                      onChange={(v) => setPublicStatus(v as PublicBranchStatus)}
                      options={PUBLIC_STATUS_OPTIONS}
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-fg mb-1">
                      Availability Display
                    </label>
                    <Dropdown
                      triggerVariant="field"
                      fullWidth
                      value={availabilityDisplay}
                      onChange={(v) =>
                        setAvailabilityDisplay(v as AvailabilityDisplayMode)
                      }
                      options={AVAILABILITY_OPTIONS}
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-fg mb-1">
                      Pending Desk Hold Window (hrs)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={168}
                      value={pendingAdmissionHours}
                      onChange={(e) => setPendingAdmissionHours(e.target.value)}
                      className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface tabular-nums text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                    />
                  </div>

                  {publicStatus === "PAUSED" && (
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-fg mb-1">
                        Expected Reopening Date
                      </label>
                      <input
                        type="date"
                        value={reopeningDate}
                        onChange={(e) => setReopeningDate(e.target.value)}
                        className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface tabular-nums text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-fg mb-1">
                      Self-Registration Mode
                    </label>
                    <Dropdown
                      triggerVariant="field"
                      fullWidth
                      value={selfAdmissionMode}
                      onChange={(v) => setSelfAdmissionMode(v as SelfAdmissionMode)}
                      options={SELF_ADMISSION_OPTIONS}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-fg mb-1">
                      Google Maps Link
                    </label>
                    <MapLocationPicker
                      value={mapUrl}
                      onChange={setMapUrl}
                      defaultQuery={branch.address || branch.name}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-fg mb-1">
                      Branch Intro / Bio
                    </label>
                    <textarea
                      rows={2}
                      value={publicBio}
                      onChange={(e) => setPublicBio(e.target.value)}
                      placeholder="Silent study hall near metro with dedicated AC cabins & lockers"
                      className="w-full p-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-control bg-sunken border border-line space-y-2">
                  <p className="font-semibold text-fg">
                    Verified Library Badge Checks (both required to show &ldquo;Verified&rdquo;)
                  </p>
                  <div className="flex flex-wrap gap-4">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-fg">
                      <input
                        type="checkbox"
                        checked={ownerPhoneVerified}
                        onChange={(e) => setOwnerPhoneVerified(e.target.checked)}
                        className="w-4 h-4 accent-accent"
                      />
                      <span>Owner desk phone confirmed</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-fg">
                      <input
                        type="checkbox"
                        checked={mapPinConfirmed}
                        onChange={(e) => setMapPinConfirmed(e.target.checked)}
                        className="w-4 h-4 accent-accent"
                      />
                      <span>Map pin confirmed within 100 m</span>
                    </label>
                  </div>
                </div>
              </Section>
            )}

            {activeTab === "media" && (
              <div className="space-y-4">
                <Section variant="card" className="p-5 sm:p-6 space-y-3">
                  <p className="font-semibold text-fg text-sm">Facility Amenities</p>
                  <div className="flex flex-wrap gap-2">
                    {BRANCH_AMENITIES.map((am) => {
                      const active = amenities.includes(am.id);
                      return (
                        <Button
                          key={am.id}
                          type="button"
                          variant={active ? "secondary" : "ghost"}
                          size="sm"
                          onClick={() =>
                            setAmenities((prev) =>
                              active
                                ? prev.filter((x) => x !== am.id)
                                : [...prev, am.id]
                            )
                          }
                          className={`!min-h-9 !px-3 !rounded-control !text-caption !font-medium ${
                            active
                              ? "!bg-accent-soft !border-accent/30 !text-accent"
                              : "!bg-surface !border-line !text-fg-2"
                          }`}
                        >
                          {am.label}
                        </Button>
                      );
                    })}
                  </div>
                </Section>

                <Section variant="card" className="p-5 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-fg text-sm">
                        Study Zones &amp; Acoustics
                      </p>
                      <p className="text-overline text-fg-3">
                        Optional. Leave empty to derive automatically from your Seat Map zones.
                      </p>
                    </div>
                    {acousticZones.length < 8 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setAcousticZones((prev) => [
                            ...prev,
                            { name: "", mode: "SILENT" },
                          ])
                        }
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Zone</span>
                      </Button>
                    )}
                  </div>

                  {acousticZones.length > 0 && (
                    <div className="space-y-2">
                      {acousticZones.map((zone, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-1 sm:grid-cols-[1fr_200px_auto] gap-2 items-center"
                        >
                          <input
                            type="text"
                            value={zone.name}
                            onChange={(e) =>
                              setAcousticZones((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, name: e.target.value } : item
                                )
                              )
                            }
                            placeholder="Zone name (e.g. Silent Cabins)"
                            className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                          />
                          <Dropdown
                            triggerVariant="field"
                            value={zone.mode}
                            onChange={(v) =>
                              setAcousticZones((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, mode: v as AcousticZoneMode }
                                    : item
                                )
                              )
                            }
                            options={ACOUSTIC_OPTIONS}
                          />
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            aria-label="Remove zone"
                            onClick={() =>
                              setAcousticZones((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5 text-bad" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>

                <Section variant="card" className="p-5 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-fg text-sm">
                        Gallery Photo Links (max 6)
                      </p>
                      <p className="text-overline text-fg-3">
                        Paste a public Google Drive file link (&ldquo;Anyone with the link&rdquo;) or direct HTTPS image URL.
                      </p>
                    </div>
                    {photos.length < 6 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setPhotos((prev) => [...prev, { url: "", caption: "" }])
                        }
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Photo</span>
                      </Button>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {photos.map((photo, idx) => {
                      const previewUrl = normalizePublicImageUrl(photo.url);
                      const hasFailed = Boolean(
                        previewUrl && failedPreviewUrls[previewUrl]
                      );
                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-control bg-sunken border border-line space-y-2"
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="w-16 h-12 rounded-control border border-line bg-surface shrink-0 overflow-hidden flex items-center justify-center">
                              {previewUrl && !hasFailed ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={previewUrl}
                                  alt={photo.caption || `Preview ${idx + 1}`}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setFailedPreviewUrls((prev) => ({
                                      ...prev,
                                      [previewUrl]: true,
                                    }))
                                  }
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Camera className="w-4 h-4 text-fg-3" />
                              )}
                            </div>

                            <div className="flex-1 min-w-0 space-y-2">
                              <DriveMediaInput
                                compact
                                value={photo.url}
                                onChange={(next) =>
                                  setPhotos((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, url: next } : item
                                    )
                                  )
                                }
                                placeholder="https://drive.google.com/file/d/.../view or direct image URL"
                              />
                              <input
                                type="text"
                                value={photo.caption}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setPhotos((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, caption: val } : item
                                    )
                                  );
                                }}
                                placeholder="Optional caption (e.g. Silent Cabins, Morning Hall)"
                                className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                              />
                            </div>

                            {photos.length > 1 && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                aria-label="Remove photo"
                                onClick={() =>
                                  setPhotos((prev) => prev.filter((_, i) => i !== idx))
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5 text-bad" />
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Section>
              </div>
            )}

            {activeTab === "safety" && (
              <div className="space-y-4">
                <Section variant="card" className="p-5 sm:p-6 space-y-3.5">
                  <div>
                    <p className="font-semibold text-fg text-sm">
                      Safety &amp; Parental Trust Signals
                    </p>
                    <p className="text-overline text-fg-3">
                      Shown as &ldquo;Owner says&rdquo; unless a proof image link is attached.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {BRANCH_SAFETY_BADGES.map((sb) => {
                      const active = safetyBadges.includes(sb.id);
                      return (
                        <Button
                          key={sb.id}
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSafetyBadges((prev) =>
                              active
                                ? prev.filter((x) => x !== sb.id)
                                : [...prev, sb.id]
                            );
                            if (!active && !safetyProofInputs[sb.id]) {
                              const existing = branch?.safetyProofs?.[sb.id];
                              setSafetyProofInputs((prev) => ({
                                ...prev,
                                [sb.id]: {
                                  note: existing?.note || "",
                                  photoUrl: existing?.photoUrl || "",
                                },
                              }));
                            }
                          }}
                          className={`!min-h-9 !px-3 !rounded-control !text-caption !font-medium ${
                            active
                              ? "!bg-ok-bg !border-ok/30 !text-ok"
                              : "!bg-surface !border-line !text-fg-2"
                          }`}
                        >
                          {sb.label}
                        </Button>
                      );
                    })}
                  </div>

                  {safetyBadges.includes("FIRE_SAFETY") && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={fireCertNumber}
                        onChange={(e) => setFireCertNumber(e.target.value)}
                        placeholder="Fire Safety Certificate No."
                        className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg font-mono text-base lg:text-sm"
                      />
                      <input
                        type="date"
                        value={fireCertExpiry}
                        onChange={(e) => setFireCertExpiry(e.target.value)}
                        className="w-full min-h-11 lg:min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg tabular-nums text-base lg:text-sm"
                      />
                    </div>
                  )}

                  {safetyBadges.length > 0 && (
                    <div className="space-y-2.5">
                      {safetyBadges.map((badgeId) => {
                        const meta = BRANCH_SAFETY_BADGES.find((b) => b.id === badgeId);
                        const proof = safetyProofInputs[badgeId] || {
                          note: "",
                          photoUrl: "",
                        };
                        return (
                          <div
                            key={badgeId}
                            className="p-3 rounded-control bg-sunken border border-line space-y-2"
                          >
                            <p className="text-caption font-semibold text-fg">
                              {meta?.label || badgeId} — Optional note &amp; proof image link
                            </p>
                            <input
                              type="text"
                              value={proof.note}
                              onChange={(e) =>
                                setSafetyProofInputs((prev) => ({
                                  ...prev,
                                  [badgeId]: { ...proof, note: e.target.value },
                                }))
                              }
                              placeholder="Short note (e.g. Corridors only, lit till 11 PM)"
                              className="w-full min-h-10 px-3 rounded-control border border-line-strong bg-surface text-fg text-base lg:text-sm"
                            />
                            <DriveMediaInput
                              compact
                              value={proof.photoUrl}
                              onChange={(next) =>
                                setSafetyProofInputs((prev) => ({
                                  ...prev,
                                  [badgeId]: { ...proof, photoUrl: next },
                                }))
                              }
                              placeholder="Google Drive / photo URL (sets Photo shown)"
                              previewShape="square"
                            />
                          </div>
                        );
                      })}

                      <label className="flex items-start gap-2 text-caption text-fg-2 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={safetyAccuracyConfirmed}
                          onChange={(e) => setSafetyAccuracyConfirmed(e.target.checked)}
                          className="w-4 h-4 mt-0.5 accent-accent"
                        />
                        <span>
                          I confirm these facility and safety statements are accurate at this branch today.
                        </span>
                      </label>
                    </div>
                  )}
                </Section>

                <Section variant="card" className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-fg mb-1">
                      House Rules (one per line)
                    </label>
                    <textarea
                      rows={4}
                      value={publicRulesText}
                      onChange={(e) => setPublicRulesText(e.target.value)}
                      placeholder={"Keep phone on silent\nCarry student ID card at entry"}
                      className="w-full p-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-fg mb-1">
                      Refund &amp; Deposit Policy
                    </label>
                    <textarea
                      rows={4}
                      value={refundPolicy}
                      onChange={(e) => setRefundPolicy(e.target.value)}
                      placeholder="Security deposit refunded in full upon key/locker return with 7-day exit notice."
                      className="w-full p-3 rounded-control border border-line-strong bg-surface text-base lg:text-sm text-fg focus:outline-none focus:border-accent"
                    />
                  </div>
                </Section>
              </div>
            )}

            <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 -mx-3.5 sm:-mx-6 px-3.5 sm:px-6 py-3 bg-surface border-t border-line lg:static lg:mx-0 lg:px-0 lg:py-0 lg:bg-transparent lg:border-t-0 flex justify-end">
              <Button type="submit" variant="primary" size="lg" loading={saving} className="w-full sm:w-auto">
                <Save className="w-4 h-4" />
                <span>{saving ? "Saving..." : "Save Library Website Settings"}</span>
              </Button>
            </div>
          </form>
        </>
      )}

      {/* Gate & Self-Join QR Poster Drawer */}
      <Drawer
        isOpen={qrDrawerOpen && Boolean(branch)}
        onClose={() => setQrDrawerOpen(false)}
        title="Gate QR & Public Links"
        subtitle={branch ? `${branch.name} (${branch.code})` : undefined}
        width="max-w-[480px]"
      >
        {branch && (
          <div className="space-y-4 text-caption">
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant={qrTarget === "SHOWCASE" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setQrTarget("SHOWCASE")}
              >
                Showcase (/b)
              </Button>
              <Button
                variant={qrTarget === "JOIN" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setQrTarget("JOIN")}
              >
                Self-Join (/join)
              </Button>
              <Button
                variant={qrTarget === "ENQUIRE" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setQrTarget("ENQUIRE")}
              >
                Enquiry
              </Button>
            </div>

            {(() => {
              const origin = typeof window !== "undefined" ? window.location.origin : "";
              const path =
                qrTarget === "JOIN"
                  ? `/b/${encodeURIComponent(branchSlug)}/join?source=qr_poster`
                  : qrTarget === "ENQUIRE"
                  ? `/b/${encodeURIComponent(branchSlug)}/enquire?source=qr_gate`
                  : `/b/${encodeURIComponent(branchSlug)}?source=qr_poster`;
              const fullUrl = `${origin}${path}`;
              return (
                <>
                  <div className="p-5 rounded-container bg-sunken border border-line text-center space-y-3">
                    {qrSvg && (
                      <div
                        className="inline-block p-3 bg-white rounded-control border border-line"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-fg">{branch.name}</p>
                      <p className="text-fg-2">
                        {qrTarget === "JOIN"
                          ? "Scan to fill enrollment form, pick a seat, and submit"
                          : qrTarget === "ENQUIRE"
                          ? "Scan to send a quick seat enquiry or book a visit"
                          : "Scan to view live shift seats, plans, rules & join online"}
                      </p>
                    </div>
                    <p className="font-mono text-fg-3 break-all">{path}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        void navigator.clipboard.writeText(fullUrl);
                        showToast("Link copied.", "success");
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Link
                    </Button>
                    <Link
                      href={path}
                      target="_blank"
                      className={buttonClasses({ variant: "secondary", size: "sm" })}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Preview Page
                    </Link>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => window.print()}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Poster
                    </Button>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </Drawer>
    </div>
  );
}

export default function PublicPageManagerPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-page" />}>
      <PublicPageManagerInner />
    </Suspense>
  );
}
