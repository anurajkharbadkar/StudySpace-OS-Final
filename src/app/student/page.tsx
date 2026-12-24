"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Bell, KeyRound, Phone, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { MobileDetailSheet } from "@/components/ui/MobileDetailSheet";
import { StudentShell } from "@/components/student/StudentShell";
import { StudentHomeTab } from "@/components/student/StudentHomeTab";
import { StudentAttendanceTab } from "@/components/student/StudentAttendanceTab";
import { StudentPayTab } from "@/components/student/StudentPayTab";
import { StudentRequestsTab } from "@/components/student/StudentRequestsTab";
import { StudentMeTab } from "@/components/student/StudentMeTab";
import { QrCheckInSheet } from "@/components/student/QrCheckInSheet";
import { DigitalIdCardModal } from "@/components/students/DigitalIdCard";
import { resolveStudentDigitalIdCard } from "@/lib/domain/digital-id-card";
import {
  STUDENT_PORTAL_COPY,
  type StudentLocale,
} from "@/lib/i18n/student-translations";
import type { StudentPortalMeResponse, StudentTabId } from "@/components/student/types";
import type { Notice, StudentRequestType } from "@/types";

const OFFLINE_CACHE_KEY = "studyspace_student_me_cache_v1";

export default function StudentPortalPage() {
  const router = useRouter();
  const routerRef = React.useRef(router);
  routerRef.current = router;
  const [data, setData] = useState<StudentPortalMeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<StudentTabId>("home");
  const [requestPreset, setRequestPreset] = useState<StudentRequestType | null>(null);
  const [qrSheetOpen, setQrSheetOpen] = useState(false);
  const [idCardOpen, setIdCardOpen] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [allNotices, setAllNotices] = useState<Notice[]>([]);
  const [undoBanner, setUndoBanner] = useState<{
    action: "CHECK_IN" | "CHECK_OUT";
    time: string;
    recordId: string;
  } | null>(null);
  const [localeOverride, setLocaleOverride] = useState<StudentLocale | null>(null);
  const [pinLocked, setPinLocked] = useState(false);
  const [pinUnlockInput, setPinUnlockInput] = useState("");
  const [pinUnlockError, setPinUnlockError] = useState<string | null>(null);
  const [pinBusy, setPinBusy] = useState(false);

  const loadMe = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/student/me", { cache: "no-store" });
      if (res.status === 401) {
        routerRef.current.replace("/student/login");
        return;
      }
      const json = (await res.json()) as StudentPortalMeResponse & { error?: string };
      if (!res.ok) {
        setError(json.error || "Unable to load your student pass.");
        return;
      }
      setData(json);
      if (json.appConfig?.hasAppPin && json.student?.id && typeof window !== "undefined") {
        const unlocked = sessionStorage.getItem(`studyspace_pin_ok_${json.student.id}`) === "1";
        setPinLocked(!unlocked);
      } else {
        setPinLocked(false);
      }
      setIsOffline(false);
      try {
        localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(json));
      } catch {
        // ignore storage quota
      }
    } catch {
      try {
        const cachedRaw = localStorage.getItem(OFFLINE_CACHE_KEY);
        if (cachedRaw) {
          setData(JSON.parse(cachedRaw) as StudentPortalMeResponse);
          setIsOffline(true);
          return;
        }
      } catch {
        // ignore parse failure
      }
      setError("Network unavailable. Connect to the internet to load your pass.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOnline = () => {
      setIsOffline(false);
      void loadMe();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [loadMe]);

  const loadNotices = async () => {
    setNoticesOpen(true);
    try {
      const res = await fetch("/api/student/notices", { cache: "no-store" });
      if (res.ok) {
        const j = (await res.json()) as { notices?: Notice[] };
        setAllNotices(j.notices || data?.notices || []);
      }
    } catch {
      setAllNotices(data?.notices || []);
    }
  };

  const handleMarkNoticeRead = async (noticeId: string) => {
    await fetch("/api/student/notices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ noticeId }),
    }).catch(() => {});
    await loadMe();
  };

  const handleScanCheckIn = async (payload: {
    qrCode?: string;
    manualCode?: string;
    wifiSsid?: string;
    location?: { lat: number; lng: number } | null;
  }) => {
    try {
      const res = await fetch("/api/student/attendance/qr-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        actionRequired?: string;
        action?: "CHECK_IN" | "CHECK_OUT";
        record?: { id: string; timestamp: string };
      };
      if (!res.ok || !json.success) {
        return {
          ok: false,
          error: json.error || "Check-in failed.",
          actionRequired: json.actionRequired,
        };
      }
      if (json.action && json.record) {
        setUndoBanner({
          action: json.action,
          time: json.record.timestamp,
          recordId: json.record.id,
        });
      }
      await loadMe();
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error while checking in. Connect and try again." };
    }
  };

  const handleUndoScan = async () => {
    if (!undoBanner) return;
    await fetch("/api/student/attendance/qr-scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ undo: true, undoRecordId: undoBanner.recordId }),
    });
    setUndoBanner(null);
    await loadMe();
  };

  const locale: StudentLocale =
    localeOverride ||
    data?.student?.preferredLocale ||
    data?.appConfig?.languages.defaultLocale ||
    "en";
  const copy = STUDENT_PORTAL_COPY[locale] || STUDENT_PORTAL_COPY.en;

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  // Loading Skeleton (11.3)
  if (loading && !data) {
    return (
      <div className="min-h-dvh bg-page flex flex-col items-center">
        <div className="w-full max-w-[480px] p-4 space-y-4">
          <div className="h-12 rounded-container bg-sunken animate-pulse" />
          <div className="h-24 rounded-container bg-sunken animate-pulse" />
          <div className="h-12 rounded-control bg-sunken animate-pulse" />
          <div className="h-32 rounded-container bg-sunken animate-pulse" />
        </div>
      </div>
    );
  }

  // Error State (11.3)
  if (error || !data) {
    return (
      <div className="min-h-dvh bg-page flex items-center justify-center p-4">
        <Section className="max-w-sm w-full p-6 text-center space-y-3">
          <AlertCircle className="w-6 h-6 text-bad mx-auto" />
          <p className="text-sm font-semibold text-fg">{error || "Unable to open Student App"}</p>
          <div className="flex flex-col gap-2">
            <Button type="button" variant="primary" size="lg" onClick={() => void loadMe()}>
              <RefreshCw className="w-4 h-4" />
              <span>{copy.retry}</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => router.replace("/student/login")}
            >
              Back to Sign In
            </Button>
          </div>
        </Section>
      </div>
    );
  }

  // Library switched Student App off (12.1)
  if (data.appDisabled) {
    return (
      <div className="min-h-dvh bg-page flex items-center justify-center p-4">
        <Section className="max-w-sm w-full p-6 text-center space-y-3">
          <ShieldAlert className="w-6 h-6 text-warn mx-auto" />
          <h1 className="text-base font-semibold text-fg">{data.library.name}</h1>
          <p className="text-caption text-fg-2">{data.disabledMessage}</p>
          {data.library.deskPhone && (
            <a
              href={`tel:${data.library.deskPhone}`}
              className="inline-flex items-center gap-1.5 text-caption font-semibold text-accent underline"
            >
              <Phone className="w-4 h-4" />
              <span>{data.library.deskPhone}</span>
            </a>
          )}
        </Section>
      </div>
    );
  }

  const student = data.student!;
  const unreadBell = (data.unreadNoticeCount || 0) + (data.unreadNotificationCount || 0);

  if (pinLocked && data.appConfig?.hasAppPin) {
    return (
      <div className="min-h-dvh bg-page flex items-center justify-center p-4" data-testid="student-pin-lock">
        <Section className="max-w-sm w-full p-6 space-y-4">
          <div className="text-center space-y-1">
            <KeyRound className="w-7 h-7 text-accent mx-auto" />
            <h1 className="text-base font-semibold text-fg">{data.library.name}</h1>
            <p className="text-caption text-fg-2">
              Enter your 4-digit App PIN to unlock {student.firstName}&apos;s pass.
            </p>
          </div>
          {pinUnlockError && (
            <div role="alert" className="p-2.5 rounded-control bg-bad-tint border border-bad/30 text-caption text-bad">
              {pinUnlockError}
            </div>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPinBusy(true);
              setPinUnlockError(null);
              try {
                const res = await fetch("/api/student/pin", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "VERIFY_PIN", pin: pinUnlockInput }),
                });
                const json = (await res.json()) as { success?: boolean; error?: string };
                if (!res.ok || !json.success) {
                  setPinUnlockError(json.error || "Incorrect PIN.");
                  return;
                }
                sessionStorage.setItem(`studyspace_pin_ok_${student.id}`, "1");
                setPinLocked(false);
                setPinUnlockInput("");
              } finally {
                setPinBusy(false);
              }
            }}
            className="space-y-3"
          >
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              autoFocus
              value={pinUnlockInput}
              onChange={(e) => setPinUnlockInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="0000"
              className="w-full min-h-12 px-3 rounded-control border border-line-strong bg-surface text-fg text-center font-mono tracking-[0.4em] text-lg outline-none focus:border-accent"
            />
            <Button type="submit" variant="primary" size="lg" loading={pinBusy} className="w-full justify-center">
              Unlock Pass
            </Button>
          </form>
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={async () => {
              await fetch("/api/student/auth/logout", { method: "POST" }).catch(() => {});
              router.replace("/student/login");
            }}
            className="w-full justify-center"
          >
            Forgot PIN? Sign out &amp; use OTP
          </Button>
        </Section>
      </div>
    );
  }

  const attendanceEnabled = data.appConfig?.modules?.attendance !== false;
  const noticesEnabled = data.appConfig?.modules?.notices !== false;

  return (
    <StudentShell
      libraryName={data.library.name}
      activeTab={activeTab === "attendance" && !attendanceEnabled ? "home" : activeTab}
      onChangeTab={(tab) => {
        setActiveTab(tab);
        if (tab !== "requests") setRequestPreset(null);
      }}
      attendanceEnabled={attendanceEnabled}
      noticesEnabled={noticesEnabled}
      unreadBellCount={unreadBell}
      onOpenNotifications={() => void loadNotices()}
      onOpenHelp={() => setHelpOpen(true)}
      isOffline={isOffline}
      copy={copy}
    >
      {/* First-sign-in Privacy Notice Confirmation Card (ST-S01) */}
      {data.preferences?.privacyNoticeAccepted === false && (
        <Section className="p-4 space-y-2.5 border-accent bg-accent-soft">
          <p className="text-sm font-semibold text-fg">Privacy &amp; Data Notice</p>
          <p className="text-caption text-fg-2">
            {data.appConfig?.retention.dataFiduciaryName || data.library.name} keeps your pass,
            payment receipts, and scan attendance to run your seat and desk reminders.
          </p>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={async () => {
              await fetch("/api/student/consent", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ purpose: "PRIVACY_NOTICE", optIn: true }),
              });
              await loadMe();
            }}
          >
            Accept &amp; Continue
          </Button>
        </Section>
      )}

      {activeTab === "home" && (
        <StudentHomeTab
          data={data}
          copy={copy}
          undoBanner={undoBanner}
          onUndoCheckIn={() => void handleUndoScan()}
          onOpenCheckInSheet={() => setQrSheetOpen(true)}
          onJumpTab={(tab, preset) => {
            if (preset) setRequestPreset(preset);
            setActiveTab(tab);
          }}
          onOpenIdCard={() => setIdCardOpen(true)}
          onOpenAllNotices={() => void loadNotices()}
        />
      )}

      {activeTab === "attendance" && (
        <StudentAttendanceTab
          streaksEnabled={Boolean(data.appConfig?.features.streaks)}
          copy={copy}
          onReportCorrection={() => {
            setRequestPreset("ATTENDANCE_CORRECTION");
            setActiveTab("requests");
          }}
        />
      )}

      {activeTab === "pay" && (
        <StudentPayTab me={data} copy={copy} onRefreshMe={loadMe} />
      )}

      {activeTab === "requests" && (
        <StudentRequestsTab
          me={data}
          copy={copy}
          initialPreset={requestPreset}
          onClearPreset={() => setRequestPreset(null)}
          onRefreshMe={loadMe}
        />
      )}

      {activeTab === "me" && (
        <StudentMeTab
          me={data}
          locale={locale}
          onChangeLocale={(loc) => setLocaleOverride(loc)}
          copy={copy}
          onOpenIdCard={() => setIdCardOpen(true)}
          onRefreshMe={loadMe}
          onSignedOut={() => {
            if (typeof window !== "undefined") {
              window.location.assign("/student/login");
            } else {
              router.replace("/student/login");
            }
          }}
        />
      )}

      <QrCheckInSheet
        isOpen={qrSheetOpen}
        onClose={() => setQrSheetOpen(false)}
        isCheckedIn={Boolean(data.activeSession)}
        qrCheckInMode={data.appConfig?.qrCheckInMode || "BOTH"}
        secondCheckMode={data.appConfig?.secondCheckMode || "NONE"}
        dailyQrSvg={data.dailyQrSvg}
        studentCode={student.studentCode}
        copy={copy}
        onSubmitScan={handleScanCheckIn}
        onJumpToPay={() => setActiveTab("pay")}
      />

      <DigitalIdCardModal
        isOpen={idCardOpen}
        onClose={() => setIdCardOpen(false)}
        card={resolveStudentDigitalIdCard({
          student: {
            id: student.id,
            tenantId: data.library.tenantId,
            studentCode: student.studentCode,
            digitalIdCard: student.digitalIdCard
              ? {
                  cardNumber: student.digitalIdCard.cardNumber,
                  issuedAt: student.digitalIdCard.issuedAt,
                  verificationCode: student.digitalIdCard.verificationCode,
                }
              : undefined,
            fullName: student.fullName,
            avatarUrl: student.avatarUrl || undefined,
            examTarget: student.examTarget || undefined,
            joinDate: student.joinDate,
            status: student.status,
            activeMembership: student.activeMembership || undefined,
          },
          libraryName: data.library.name,
          branchName: data.library.branchName,
          libraryLogoUrl: data.library.logoUrl,
          deskPhone: data.library.deskPhone,
          lockerCode: data.locker?.lockerCode,
        })}
        qrSvgOverride={student.digitalIdCard?.qrSvg}
        shiftWindow={student.digitalIdCard?.shiftWindow}
      />

      {/* Notices Drawer Sheet */}
      <MobileDetailSheet
        isOpen={noticesOpen}
        onClose={() => setNoticesOpen(false)}
        title={copy.notices}
        subtitle={data.library.name}
        fields={[]}
      >
        <div className="space-y-3 text-caption">
          {allNotices.length === 0 ? (
            <p className="text-fg-3 py-4 text-center">{copy.noNotices}</p>
          ) : (
            <div className="divide-y divide-line border border-line rounded-container overflow-hidden">
              {allNotices.map((n) => {
                const isRead = (n.readByStudentIds || []).includes(student.id);
                return (
                  <div key={n.id} className="p-3.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-sm text-fg flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5 text-accent shrink-0" />
                        <span>{n.title}</span>
                      </p>
                      {!isRead && (
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={() => void handleMarkNoticeRead(n.id)}
                          className="shrink-0"
                        >
                          Mark read
                        </Button>
                      )}
                    </div>
                    <p className="text-fg-2">{n.body}</p>
                    <p className="text-overline text-fg-3 tabular-nums">{n.publishAt.slice(0, 10)}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </MobileDetailSheet>

      {/* Help & FAQs Sheet */}
      <MobileDetailSheet
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        title={copy.shortcuts.help}
        subtitle={data.library.branchName}
        fields={[]}
      >
        <div className="space-y-4 text-caption">
          <div className="p-3.5 rounded-container bg-sunken border border-line space-y-2">
            <p className="font-semibold text-fg">Frequently Asked Questions</p>
            <div className="space-y-1.5 text-fg-2">
              <p><strong>Check-in not scanning?</strong> Enter the 6-character code shown on the reception screen.</p>
              <p><strong>Changed phone number?</strong> Visit the front desk with ID proof to update your login number.</p>
              <p><strong>Need a pause or seat swap?</strong> Open the Requests tab to send a request to the desk.</p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {data.library.deskPhone && (
              <a
                href={`tel:${data.library.deskPhone}`}
                className="w-full min-h-11 px-4 rounded-control bg-accent text-on-accent font-semibold inline-flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                <span>{copy.callDesk}: {data.library.deskPhone}</span>
              </a>
            )}
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => {
                setHelpOpen(false);
                setRequestPreset("COMPLAINT");
                setActiveTab("requests");
              }}
              className="w-full justify-center"
            >
              Open a Helpdesk Ticket
            </Button>
          </div>
        </div>
      </MobileDetailSheet>
    </StudentShell>
  );
}
