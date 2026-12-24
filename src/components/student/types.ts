import type {
  AttendanceRecord,
  Notice,
  PaymentTransaction,
  StudentAppFeatureToggles,
  StudentRequest,
} from "@/types";
import type { StudentLocale } from "@/lib/i18n/student-translations";

export type StudentTabId = "home" | "attendance" | "pay" | "requests" | "me";

export interface StudentPortalMeResponse {
  success: boolean;
  appDisabled?: boolean;
  disabledMessage?: string;
  role?: "STUDENT" | "GUARDIAN";
  guardianCanPay?: boolean;
  library: {
    tenantId?: string;
    name: string;
    branchId?: string;
    branchCode?: string;
    branchName: string;
    logoUrl?: string;
    address?: string;
    openingHours?: string;
    deskPhone?: string;
    whatsappNumber?: string;
    welcomeText?: string;
    gstin?: string;
  };
  appConfig?: {
    enabled?: boolean;
    modules?: import("@/lib/domain/workspace-modules").TenantModulesConfig;
    qrCheckInMode: "LIVE_SCREEN" | "STATIC_POSTER" | "BOTH";
    secondCheckMode: "NONE" | "WIFI" | "LOCATION" | "STAFF_CONFIRM";
    features: StudentAppFeatureToggles;
    languages: {
      defaultLocale: StudentLocale;
      enabled: StudentLocale[];
    };
    paymentGateway: {
      enabled: boolean;
      provider: "RAZORPAY" | "CASHFREE" | "SANDBOX";
      upiQrDirectEnabled: boolean;
      upiId?: string;
      allowPartPayment: boolean;
    };
    retention: {
      idDocDeleteAfterDays: number;
      dataFiduciaryName?: string;
      grievanceContact?: string;
      dpoName?: string;
    };
    requirePinOrPasskey: boolean;
    hasAppPin?: boolean;
    hasPassword?: boolean;
  };
  student?: {
    id: string;
    studentCode: string;
    digitalIdCard?: {
      cardNumber: string;
      issuedAt: string;
      verificationCode: string;
      qrPayload: string;
      qrSvg?: string;
      shiftWindow?: string;
    };
    fullName: string;
    firstName: string;
    maskedPhone: string;
    email: string;
    status: string;
    joinDate: string;
    dateOfBirth?: string | null;
    isMinor?: boolean;
    depositPaise: number;
    kycDocType?: string | null;
    examTarget?: string | null;
    avatarUrl?: string | null;
    preferredLocale?: StudentLocale;
    guardianName?: string | null;
    guardianPhone?: string | null;
    documentsCount?: number;
    documents?: Array<{
      id: string;
      kind: "ID_PROOF" | "PHOTO";
      fileName: string;
      dataUrl: string;
      uploadedAt: string;
      verified?: boolean;
    }>;
    activeMembership: {
      id: string;
      planId: string;
      planName: string;
      shiftId: string;
      shiftName: string;
      seatId: string;
      seatCode: string;
      startDate: string;
      endDate: string;
      feePaise?: number;
      paidAmountPaise?: number;
      balanceDuePaise?: number;
      balanceDue?: number;
      status: string;
    } | null;
    daysLeft?: number | null;
  };
  dailyQrToken?: string;
  dailyQrSvg?: string;
  activeSession?: {
    seatCode: string;
    checkInTime: string;
    shiftName: string;
    shiftEndTime?: string;
  } | null;
  locker?: {
    lockerCode: string;
    floor: number;
  } | null;
  nextDue?: {
    amountPaise: number;
    dueDate: string;
    planName: string;
    renewalSoon?: boolean;
  } | null;
  openRequestsCount?: number;
  notices?: Notice[];
  unreadNoticeCount?: number;
  unreadNotificationCount?: number;
  lastAttendanceRecord?: AttendanceRecord | null;
  referralsCount?: number;
  payments?: PaymentTransaction[];
  attendance?: AttendanceRecord[];
  preferences?: {
    whatsappServiceOptOut: boolean;
    whatsappMarketingOptOut: boolean;
    privacyNoticeAccepted?: boolean;
    attendanceLocationConsent?: boolean;
    photoDocumentsConsent?: boolean;
  };
}

export interface StudentPassesPayload {
  activeMembership: NonNullable<StudentPortalMeResponse["student"]>["activeMembership"];
  pastMemberships: Array<{
    id: string;
    planName: string;
    shiftName: string;
    seatCode: string;
    period: string;
    feePaise?: number;
    fee?: number;
    status: string;
  }>;
  depositPaise: number;
  pauseSummary: {
    maxPauseDays: number;
    usedPauseDays: number;
    remainingPauseDays: number;
    activePause: { id: string; pauseStartDate: string; expectedResumeDate: string } | null;
  };
  freeSeats: Array<{ id: string; seatCode: string; floor: number; zone: string; type: string }>;
  availablePlans: Array<{
    id: string;
    name: string;
    durationDays: number;
    basePricePaise: number;
    seatType: string;
    shiftId?: string | null;
    shiftName?: string | null;
  }>;
  availableShifts: Array<{
    id: string;
    code: string;
    name: string;
    startTime: string;
    endTime: string;
  }>;
}

export interface StudentRequestsResponse {
  requests: StudentRequest[];
}
