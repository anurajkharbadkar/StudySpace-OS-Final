import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import StudentPortalPage from "@/app/student/page";
import StudentLoginPage from "@/app/student/login/page";
import { StudentAppSettingsCard } from "@/components/settings/StudentAppSettingsCard";
import { StudentRequestsQueue } from "@/components/students/StudentRequestsQueue";
import { StudentAppAccessCard } from "@/components/students/StudentAppAccessCard";

const pushMock = vi.fn();
const replaceMock = vi.fn();
const routerMock = { push: pushMock, replace: replaceMock, back: vi.fn() };
const searchParamsMock = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => "/student",
  useSearchParams: () => searchParamsMock,
}));

const MOCK_ME_PAYLOAD = {
  success: true,
  role: "STUDENT",
  guardianCanPay: true,
  library: {
    tenantId: "tenant-apex",
    name: "Apex Study Library",
    branchName: "Main Branch",
    deskPhone: "9876500001",
    openingHours: "6:00 AM - 10:00 PM",
  },
  appConfig: {
    qrCheckInMode: "BOTH",
    secondCheckMode: "NONE",
    features: {
      onlinePayment: true,
      upiQrFallback: true,
      coupons: true,
      referrals: true,
      seatChange: true,
      pausePass: true,
      shiftChange: true,
      lockerRequests: true,
      documentsUpload: true,
      studyTimer: true,
      streaks: true,
      seatView: true,
      notices: true,
    },
    languages: { defaultLocale: "en", enabled: ["en", "hi", "mr"] },
    paymentGateway: {
      enabled: true,
      provider: "SANDBOX",
      upiQrDirectEnabled: true,
      upiId: "apexstudy@okicici",
      allowPartPayment: false,
    },
    retention: { idDocDeleteAfterDays: 90, dataFiduciaryName: "Apex Study Library" },
    requirePinOrPasskey: false,
    hasAppPin: false,
  },
  student: {
    id: "stu-1",
    studentCode: "APX-1001",
    fullName: "Aarav Sharma",
    firstName: "Aarav",
    maskedPhone: "******4321",
    email: "aarav@example.com",
    status: "ACTIVE",
    joinDate: "2026-09-01",
    depositPaise: 50000,
    preferredLocale: "en",
    activeMembership: {
      id: "mem-1",
      planId: "plan-1",
      planName: "Monthly Morning",
      shiftId: "sh-1",
      shiftName: "Morning (6AM - 2PM)",
      seatId: "seat-1",
      seatCode: "A-04",
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      feePaise: 150000,
      paidAmountPaise: 120000,
      balanceDuePaise: 30000,
      status: "ACTIVE",
    },
    daysLeft: 13,
  },
  dailyQrToken: "SSQR:mock",
  dailyQrSvg: "<svg />",
  activeSession: null,
  locker: null,
  nextDue: { amountPaise: 30000, dueDate: "2026-12-31" },
  openRequestsCount: 1,
  notices: [
    {
      id: "not-1",
      tenantId: "tenant-apex",
      title: "Sunday Timing Update",
      body: "Hall opens at 7 AM on Sundays.",
      publishAt: "2026-12-18T00:00:00Z",
      createdBy: "Owner",
      readByStudentIds: [],
      createdAt: "2026-12-18T00:00:00Z",
    },
  ],
  unreadNoticeCount: 1,
  unreadNotificationCount: 0,
  payments: [],
  attendance: [],
  preferences: {
    whatsappServiceOptOut: false,
    whatsappMarketingOptOut: true,
    privacyNoticeAccepted: true,
  },
};

describe("Student App Portal UI, EN/HI/MR Localization & Staff Controls", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it("renders all 5 tabs on /student, switches EN -> HI -> MR labels, and emits zero banned glyphs", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/student/me/profile")) {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (url.startsWith("/api/student/me")) {
        return new Response(JSON.stringify(MOCK_ME_PAYLOAD), { status: 200 });
      }
      if (url.startsWith("/api/student/attendance")) {
        return new Response(
          JSON.stringify({
            success: true,
            month: "2026-12",
            total: 0,
            summary: { daysPresent: 4, totalHours: 18, streakDays: 4 },
            presentDates: [],
            rows: [],
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/student/payments")) {
        return new Response(JSON.stringify({ success: true, payments: [], orders: [] }), { status: 200 });
      }
      if (url.startsWith("/api/student/passes")) {
        return new Response(
          JSON.stringify({
            success: true,
            activeMembership: MOCK_ME_PAYLOAD.student.activeMembership,
            availablePlans: [],
            availableShifts: [],
            freeSeats: [],
            pauseSummary: { remainingPauseDays: 5, activePause: null },
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/student/requests")) {
        return new Response(JSON.stringify({ success: true, requests: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });

    const { container } = render(<StudentPortalPage />);

    await waitFor(() => {
      expect(screen.getByText(/Apex Study Library/i)).toBeDefined();
    });

    // Home renders student's seat & dues in tabular currency
    expect(screen.getByText(/A-04/)).toBeDefined();

    // Navigate tabs cleanly
    fireEvent.click(screen.getByRole("button", { name: /^Attendance$/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /^Attendance$/i })).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /^Pay$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Current Balance Due/i)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /^Requests$/i }));
    await waitFor(() => {
      expect(screen.getByText(/New Request/i)).toBeDefined();
    });

    // Switch language in Me tab EN -> HI -> MR
    fireEvent.click(screen.getByRole("button", { name: /^Me$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Set 4-digit App PIN Lock/i)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /^hi$/i }));
    await waitFor(() => {
      expect(screen.getByText(/हाज़िरी/)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /^mr$/i }));
    await waitFor(() => {
      expect(screen.getByText(/हजेरी/)).toBeDefined();
    });

    expect(container.textContent).not.toMatch(/[·→✓✕]/);
  });

  it("renders Staff StudentAppSettingsCard and StudentRequestsQueue without banned glyphs", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/settings/student-app")) {
        return new Response(
          JSON.stringify({
            success: true,
            settings: {
              tenantId: "tenant-apex",
              enabled: true,
              allowedOtpChannels: ["WHATSAPP", "SMS"],
              sessionDaysRemembered: 30,
              requirePinOrPasskey: false,
              qrCheckInMode: "BOTH",
              secondCheckMode: "NONE",
              geofenceRadiusMeters: 150,
              autoCheckoutGraceMinutes: 15,
              features: MOCK_ME_PAYLOAD.appConfig.features,
              approvalRules: {
                pauseMaxAutoDays: 5,
                autoApprovePause: true,
                autoApproveSeatChange: false,
                frontDeskMaxRefundPaise: 50000,
              },
              requestSlaHours: 24,
              quietHours: { startHourIst: 21, endHourIst: 7, weeklyNonServiceCap: 2, absentDaysTrigger: null },
              branding: {},
              languages: { defaultLocale: "en", enabled: ["en", "hi", "mr"] },
              paymentGateway: {
                enabled: true,
                provider: "SANDBOX",
                keyId: "",
                hasKeySecret: false,
                hasWebhookSecret: false,
                upiId: "",
                upiQrDirectEnabled: false,
                allowPartPayment: false,
                highValueStepUpPaise: 250000,
                allowCouponStacking: false,
              },
              retention: { idDocDeleteAfterDays: 90 },
            },
            adoption: {
              totalStudents: 12,
              activatedCount: 8,
              signedIn7dCount: 5,
              notActivatedCount: 4,
              pendingRequestsCount: 1,
            },
          }),
          { status: 200 }
        );
      }
      if (url.startsWith("/api/students/erasure-requests")) {
        return new Response(JSON.stringify({ success: true, requests: [] }), { status: 200 });
      }
      if (url.startsWith("/api/student-requests")) {
        return new Response(
          JSON.stringify({
            success: true,
            requests: [
              {
                id: "sreq-1",
                tenantId: "tenant-apex",
                studentId: "stu-1",
                studentName: "Aarav Sharma",
                type: "PAUSE_PASS",
                status: "SENT",
                title: "Pause Pass",
                payload: { fromDate: "2026-12-20", toDate: "2026-12-22", reason: "Exam break" },
                comments: [],
                slaOverdue: true,
                createdAt: "2026-12-17T08:00:00Z",
                updatedAt: "2026-12-17T08:00:00Z",
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });

    const toastSpy = vi.fn();
    const { container } = render(
      <div>
        <StudentAppSettingsCard canConfigure={true} showToast={toastSpy} />
        <StudentRequestsQueue canDecide={true} showToast={toastSpy} />
      </div>
    );

    await waitFor(() => {
      expect(screen.getByText(/Enable Student Portal/i)).toBeDefined();
      expect(screen.getByText(/Aarav Sharma/i)).toBeDefined();
    });

    expect(screen.queryByText(/Active \(7d\)/i)).toBeNull();

    expect(screen.getByText(/SLA Overdue/i)).toBeDefined();
    expect(screen.getByText(/Default Device Limit/i)).toBeDefined();
    expect(screen.queryByText(/Remember Personal Device/i)).toBeNull();
    expect(container.textContent).not.toMatch(/[·→✓✕]/);
  });

  it("renders hybrid Password + Forgot Password OTP StudentLoginPage cleanly", () => {
    const { container } = render(<StudentLoginPage />);
    expect(screen.getByLabelText(/Mobile Number or Student Code/i)).toBeDefined();
    expect(screen.getByLabelText(/^Password$/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /Forgot password\?/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /^Sign In$/i })).toBeDefined();
    expect(container.textContent).not.toMatch(/[·→✓✕]/);
  });

  it("renders Registered Devices and Allow Another Device / Remove / Reset controls in StudentAppAccessCard", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          appAccess: {
            activatedAt: "2026-12-18T08:00:00Z",
            lastSignedInAt: "2026-12-18T09:00:00Z",
            studentAppBlocked: false,
            studentAppBlockedReason: null,
            hasPassword: true,
            deviceLimit: 1,
            maxDevicesAllowed: null,
            libraryDeviceLimit: 1,
            registeredDevices: [
              {
                id: "dev-1",
                deviceLabel: "iPhone Safari",
                firstSeenAt: "2026-12-18T08:00:00Z",
                lastSeenAt: "2026-12-18T09:00:00Z",
                hasActiveSession: true,
                sharedDevice: false,
              },
            ],
            sessions: [],
            guardians: [],
          },
        }),
        { status: 200 }
      )
    );

    const toastSpy = vi.fn();
    const { container } = render(
      <StudentAppAccessCard
        studentId="stu-1"
        studentName="Aarav Sharma"
        canInvite={true}
        canBlock={true}
        canResetSessions={true}
        showToast={toastSpy}
      />
    );

    await waitFor(() => {
      expect(screen.getByText(/Registered Devices/i)).toBeDefined();
    });
    expect(screen.getByText(/1 \/ 1 device allowed/i)).toBeDefined();
    expect(screen.getByText(/iPhone Safari/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /Allow Another Device/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Reset Devices/i })).toBeDefined();
    expect(container.textContent).not.toMatch(/[·→✓✕]/);
  });
});
