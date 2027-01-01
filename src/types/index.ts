export type SeatStatus = 'AVAILABLE' | 'OCCUPIED' | 'EXPIRING' | 'BLOCKED';
export type SeatingType = 'RESERVED' | 'ROTATIONAL';
export type SeatZone = string;
export type LayoutCellType =
  | 'SEAT'
  | 'AISLE'
  | 'DOOR'
  | 'RECEPTION'
  | 'PILLAR'
  | 'LOCKER_BANK';
export type StudentStatus =
  | 'ENQUIRY'
  | 'PENDING'
  | 'ACTIVE'
  | 'EXPIRING'
  | 'GRACE'
  | 'EXPIRED'
  | 'FROZEN'
  | 'EXITED'
  | 'BLOCKED'
  | 'OVERDUE'
  | 'INACTIVE';

export type LifecycleState =
  | 'ENQUIRY'
  | 'PENDING'
  | 'ACTIVE'
  | 'EXPIRING'
  | 'GRACE'
  | 'EXPIRED'
  | 'FROZEN'
  | 'EXITED'
  | 'BLOCKED';
export type PaymentMethod = 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER';
export type AttendanceType = 'CHECK_IN' | 'CHECK_OUT';
export type ShiftCode = 'MORN' | 'AFTN' | 'EVEN' | 'NIGHT' | 'FULL' | (string & {});
export type CanonicalUserRole =
  | 'PLATFORM_ADMIN'
  | 'LIBRARY_OWNER'
  | 'LIBRARY_MANAGER'
  | 'FRONT_DESK_OPERATOR';
export type LegacyUserRole = 'OWNER' | 'RECEPTIONIST';
export type UserRole = CanonicalUserRole | LegacyUserRole;
export type BranchAccessMode = 'LOCKED' | 'MULTI_BRANCH';
export type OverstayStatus = 'ON_TIME' | 'GRACE_PERIOD' | 'OVERSTAY' | 'CRITICAL_OVERSTAY';
export type PaymentTransactionType = 'ADMISSION' | 'DUES' | 'RENEWAL' | 'REFUND';

export interface CashDenominations {
  d500: number;
  d200: number;
  d100: number;
  d50: number;
  d20: number;
  d10: number;
}
export type ExpenseCategory = 'RENT' | 'ELECTRICITY' | 'INTERNET' | 'MAINTENANCE' | 'REFRESHMENTS' | 'STAFF' | 'OTHER';

export type DashboardRange = 'today' | '7d' | '30d';
export type DashboardTileId =
  | 'collection_today'
  | 'dues_outstanding'
  | 'active_students'
  | 'occupancy'
  | 'inside_now'
  | 'expiring_passes'
  | 'renewal_rate'
  | 'new_admissions';
export type FocusRuleId =
  | 'collect_dues'
  | 'expiring_passes'
  | 'overstay'
  | 'daily_closing_pending'
  | 'setup_incomplete'
  | 'seats_free_waitlist'
  | 'ended_not_renewed'
  | 'quiet_students'
  | 'low_occupancy_shift'
  | 'lead_followups_due'
  | 'leads_new_uncontacted'
  | 'leads_going_cold'
  | 'lead_visits_today'
  | 'seat_holds_expiring';
export type FocusPriority = 'high' | 'medium' | 'low';

export interface UserDashboardPrefs {
  selectedTiles?: DashboardTileId[];
  dateRange?: DashboardRange;
  snoozedRules?: Record<string, string>;
  dismissedRules?: string[];
  moreShortcuts?: string[];
}

export interface FocusRulesConfig {
  enabledRules?: Partial<Record<FocusRuleId, boolean>>;
  expiringWindowDays?: number;
  lowOccupancyThresholdPercent?: number;
  quietStudentDays?: number;
  whatsappMorningSummaryEnabled?: boolean;
  holidays?: HolidayConfig[];
}

export interface HolidayConfig {
  date: string; // YYYY-MM-DD
  name: string;
  autoExtendExpiry?: boolean;
}

export interface DailyBranchSummary {
  id: string;
  tenantId: string;
  branchId?: string;
  businessDate: string;
  totalCollectionPaise: number;
  cashPaise: number;
  upiPaise: number;
  cardPaise: number;
  bankPaise: number;
  expensesPaise: number;
  activeStudentsCount: number;
  checkInsCount: number;
  occupiedSeatsCount: number;
  totalSeatsCount: number;
  occupancyPercent: number;
  updatedAt: string;
}

export interface FocusEvent {
  id: string;
  tenantId: string;
  branchId?: string;
  userId: string;
  ruleId: FocusRuleId;
  eventType: 'VIEWED' | 'ACTIONED' | 'SNOOZED' | 'DISMISSED';
  countAtTime: number;
  createdAt: string;
}

export interface Tenant {
  id: string; // e.g. "tenant-apex"
  name: string; // "Apex Study Library"
  slug?: string; // globally unique public hub slug, e.g. "apex-study-library"
  code: string; // globally unique short code, e.g. "APX"
  address?: string;
  phone?: string;
  email?: string;
  status: 'ACTIVE' | 'SUSPENDED';
  subscriptionPlan: 'BASIC' | 'PRO' | 'ENTERPRISE';
  timezone: string;
  receiptPrefix: string;
  bannerUrl?: string;
  logoUrl?: string;
  ownerPinHash?: string;
  renewalStartPolicy?: 'TODAY' | 'OLD_END_DATE';
  pauseSeatPolicy?: 'HOLD_SEAT' | 'RELEASE_SEAT';
  dailyClosingCutoffTime?: string;
  focusRulesConfig?: FocusRulesConfig;
  leadsConfig?: LeadsConfig;
  trialEndsAt?: string;
  createdAt: string;
}

export type PublicBranchStatus = 'PUBLISHED' | 'PAUSED' | 'DRAFT';
export type SelfAdmissionMode = 'ENQUIRY_ONLY' | 'PAY_AT_DESK' | 'ONLINE_PAYMENT';
export type AcousticZoneMode = 'SILENT' | 'AUDIO_EARPHONES' | 'DISCUSSION';
export type AvailabilityDisplayMode = 'BANDS' | 'EXACT' | 'HIDDEN';
export type SafetyProofLevel = 'OWNER_SAYS' | 'PHOTO_SHOWN' | 'CHECKED';

export interface BranchSafetyProof {
  level: SafetyProofLevel;
  note?: string;
  photoUrl?: string;
  certNumber?: string;
  issuer?: string;
  expiresAt?: string;
  verifiedAt?: string;
  reportCount?: number;
  hidden?: boolean;
}

export interface PreviousBranchSlug {
  slug: string;
  changedAt: string;
}

export interface BranchAcousticZone {
  name: string;
  mode: AcousticZoneMode;
}

export interface BranchPhoto {
  url: string;
  caption?: string;
  altText?: string;
}

export interface Branch {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  slug?: string;
  previousSlugs?: PreviousBranchSlug[];
  publicStatus?: PublicBranchStatus;
  reopeningDate?: string;
  selfAdmissionMode?: SelfAdmissionMode;
  availabilityDisplay?: AvailabilityDisplayMode;
  pendingAdmissionHours?: number;
  ownerPhoneVerified?: boolean;
  mapPinConfirmed?: boolean;
  safetyAccuracyConfirmedAt?: string;
  safetyProofs?: Record<string, BranchSafetyProof>;
  publicBio?: string;
  address?: string;
  phone?: string;
  mapUrl?: string;
  amenities?: string[];
  safetyBadges?: string[];
  acousticZones?: BranchAcousticZone[];
  publicRules?: string[];
  photos?: BranchPhoto[];
  openingHours?: string;
  receiptPrefix: string;
  receiptFooter?: string;
  gstin?: string;
  gracePeriodDays: number;
  expiringWindowDays: number;
  seatHoldMinutes: number;
  renewalStartPolicy?: 'TODAY' | 'OLD_END_DATE';
  pauseSeatPolicy?: 'HOLD_SEAT' | 'RELEASE_SEAT';
  dailyClosingCutoffTime?: string;
  focusRulesConfig?: FocusRulesConfig;
  refundPolicy?: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface User {
  id: string;
  email: string;
  phone?: string;
  fullName: string;
  role: UserRole;
  tenantId: string;
  defaultBranchId?: string | null;
  branchAccessMode?: BranchAccessMode;
  permissionOverrides?: Record<string, boolean>;
  dashboardPrefs?: UserDashboardPrefs;
  avatarUrl?: string;
  passwordHash?: string;
  tokenVersion?: number;
  mustChangePassword?: boolean;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface Shift {
  id: string;
  tenantId?: string;
  branchId?: string;
  name: string;
  code: string;
  startTime: string; // e.g. "06:00 AM"
  endTime: string;   // e.g. "02:00 PM"
  crossesMidnight?: boolean;
  isActive?: boolean;
}

export interface Seat {
  id: string;
  tenantId?: string;
  branchId?: string;
  roomId?: string;
  seatCode: string; // e.g. "S-001" or "A-01"
  floor: number;     // 1 or 2
  zone?: SeatZone;
  rowIndex?: number;
  colIndex?: number;
  rowLabel?: string;
  isActive?: boolean;
  type: SeatingType;
  status: SeatStatus;
  currentStudentId?: string;
  currentStudentName?: string;
  currentStudentPhone?: string;
  currentShiftId?: string;
  expiryDate?: string;
  balanceDue?: number;
  balanceDuePaise?: number;
  blockedReason?: string;
}

export type LockerStatus = 'AVAILABLE' | 'ASSIGNED' | 'MAINTENANCE';
export type LockerKeyStatus = 'AT_DESK' | 'WITH_STUDENT' | 'LOST';
export type WaitlistStatus = 'WAITING' | 'OFFERED' | 'CONVERTED' | 'CANCELLED';

export interface Locker {
  id: string;
  tenantId: string;
  branchId?: string;
  lockerCode: string;
  floor: number;
  rentPaise: number;
  depositPaise: number;
  status: LockerStatus;
  keyStatus: LockerKeyStatus;
  assignedStudentId?: string;
  assignedStudentName?: string;
  assignedAt?: string;
}

export interface WaitlistEntry {
  id: string;
  tenantId: string;
  branchId?: string;
  studentName: string;
  phone: string;
  preferredShiftId: string;
  preferredFloor?: number;
  preferredZone?: SeatZone;
  status: WaitlistStatus;
  notes?: string;
  leadId?: string;
  createdAt: string;
  offeredAt?: string;
}

export interface RoomLayoutCell {
  row: number;
  col: number;
  cellType: LayoutCellType;
  seatId?: string;
  label?: string;
}

export type DoorClockPosition = 12 | 3 | 6 | 9;

export interface RoomLayout {
  id: string;
  tenantId: string;
  branchId?: string;
  name: string;
  floor: number;
  zone?: SeatZone;
  doorPosition?: DoorClockPosition | null;
  displayOrder?: number;
  rows: number;
  cols: number;
  aisleAfterCols?: number[];
  cells: RoomLayoutCell[];
  updatedAt: string;
}

export interface MembershipPlan {
  id: string;
  tenantId?: string;
  branchId?: string;
  name: string;
  durationDays: number;
  basePrice: number;
  basePricePaise?: number;
  shiftId?: string;
  shiftIds?: string[];
  shiftName?: string;
  seatType?: SeatingType;
  maxPauseDays?: number;
  billingMode?: 'FIXED_DAYS' | 'CALENDAR_MONTH';
  proRataFirstMonth?: boolean;
  roundingRule?: 'NEAREST_RUPEE' | 'CEIL_RUPEE' | 'FLOOR_RUPEE';
  depositPaise?: number;
  registrationFeePaise?: number;
  savePercent?: number;
  popular?: boolean;
  isActive?: boolean;
}

export interface ActiveMembership {
  id: string;
  planId: string;
  planName: string;
  shiftId: string;
  shiftName: string;
  seatId: string;
  seatCode: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  fee: number;
  feePaise?: number;
  paidAmount: number;
  paidAmountPaise?: number;
  balanceDue: number;
  balanceDuePaise?: number;
  status:
    | 'ACTIVE'
    | 'EXPIRING'
    | 'GRACE'
    | 'OVERDUE'
    | 'EXPIRED'
    | 'PAUSED'
    | 'FROZEN'
    | 'EXITED'
    | 'BLOCKED'
    | 'PENDING'
    | 'ENQUIRY';
  studentId?: string;
  studentName?: string;
  isSample?: boolean;
}

export interface PastMembership {
  id: string;
  planName: string;
  shiftName: string;
  seatCode: string;
  period: string;
  fee: number;
  feePaise?: number;
  status: 'COMPLETED' | 'CANCELLED';
}

export interface DigitalIdCardMeta {
  cardNumber: string; // e.g. "ID-APX-1042"
  issuedAt: string; // ISO timestamp
  verificationCode: string; // e.g. "SS-7F4A-9B12"
}

export interface StudentDocument {
  id: string;
  kind: 'ID_PROOF' | 'PHOTO';
  fileName: string;
  mimeType: string;
  dataUrl: string;
  uploadedAt: string;
  verified?: boolean;
}

export interface Student {
  id: string;
  tenantId?: string;
  branchId?: string;
  studentCode: string; // e.g. "APX-1042"
  digitalIdCard?: DigitalIdCardMeta;
  fullName: string;
  phone: string;
  email: string;
  avatarUrl?: string;
  status: StudentStatus;
  joinDate: string;
  deposit?: number;
  depositPaise?: number;
  activeMembership?: ActiveMembership;
  pastMemberships?: PastMembership[];
  kycDocType?: string;
  kycDocNumber?: string;
  emergencyContact?: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  examTarget?: string;
  guardianName?: string;
  guardianPhone?: string;
  isMinor?: boolean;
  notes?: string;
  leadId?: string;
  acquisitionSource?: string;
  preferredLocale?: 'en' | 'hi' | 'mr';
  studentAppBlocked?: boolean;
  studentAppBlockedReason?: string;
  studentAppFeaturesOverride?: Partial<StudentAppFeatureToggles>;
  maxDevicesAllowed?: number;
  passwordHash?: string;
  passwordSetAt?: string;
  appPinHash?: string;
  guardianVerifiedAt?: string;
  guardianCanPay?: boolean;
  guardianCanView?: boolean;
  lastActivatedAt?: string;
  lastSignedInAt?: string;
  pendingExpiresAt?: string;
  pendingPaymentOption?: 'PAY_AT_DESK' | 'UPI_DIRECT' | 'ONLINE_SANDBOX';
  pendingSubmittedAt?: string;
  documents?: StudentDocument[];
  isSample?: boolean;
}

export interface PaymentTransaction {
  id: string;
  tenantId?: string;
  branchId?: string;
  receiptNo: string; // e.g. "APX-2026-084"
  studentId: string;
  studentName: string;
  studentPhone: string;
  amount: number;
  amountPaise?: number;
  balanceRemaining: number;
  balanceRemainingPaise?: number;
  method: PaymentMethod;
  transactionType?: PaymentTransactionType;
  originalPaymentId?: string;
  idempotencyKey?: string;
  refId?: string;
  date: string; // ISO string
  notes?: string;
  planName: string;
  seatCode: string;
  isSample?: boolean;
}

export interface AttendanceRecord {
  id: string;
  tenantId?: string;
  branchId?: string;
  studentId: string;
  studentName: string;
  studentPhone: string;
  seatCode: string;
  shiftId: string;
  shiftName: string;
  type: AttendanceType;
  timestamp: string; // e.g. "08:15 AM"
  date: string;      // YYYY-MM-DD
  durationMinutes?: number;
  overstayStatus?: OverstayStatus;
  overstayMinutes?: number;
  source?: 'MANUAL' | 'QR_SCAN';
  operatorId?: string;
  idempotencyKey?: string;
  isSample?: boolean;
}

export interface DailyClosing {
  id: string;
  tenantId?: string;
  branchId?: string;
  scope?: 'TENANT' | 'BRANCH' | 'STAFF';
  date: string;
  systemCash: number;
  systemCashPaise?: number;
  countedCash: number;
  countedCashPaise?: number;
  variance: number;
  variancePaise?: number;
  denominations?: CashDenominations;
  cashAdmissionsPaise?: number;
  cashDuesPaise?: number;
  cashRefundsPaise?: number;
  reason?: string;
  closedBy: string;
  closedByUserId?: string;
  closedByRole?: UserRole;
  timestamp: string;
  createdAt?: string;
  idempotencyKey?: string;
  status: 'RECONCILED' | 'VARIANCE_FLAGGED';
}

export interface AdmissionFormData {
  fullName: string;
  phone: string;
  email: string;
  kycType: string;
  kycDocNumber?: string;
  kycDocUrl?: string;
  emergencyContact: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  examTarget?: string;
  avatarUrl?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianConsentGiven?: boolean;
  allowSharedFamilyPhone?: boolean;
  privacyNoticeVersion?: string;
  planId: string;
  shiftId: string;
  seatId: string;
  startDate: string;
  fee: number;
  feePaise?: number;
  deposit: number;
  depositPaise?: number;
  paidAmount: number;
  paidAmountPaise?: number;
  paymentMethod: PaymentMethod;
  paymentRef?: string;
  notes?: string;
  leadId?: string;
  waitlistId?: string;
  acquisitionSource?: string;
}

export interface ActiveSession {
  tenantId?: string;
  studentId: string;
  studentName: string;
  seatCode: string;
  shiftId?: string;
  shiftName: string;
  shiftEndTime?: string;
  scheduledEndIso?: string;
  checkInTime: string;
  date: string;
  elapsedMinutes?: number;
  isOverstaying?: boolean;
  overstayStatus?: OverstayStatus;
  overstayMinutes?: number;
}

export type Membership = ActiveMembership | PastMembership;
export type AttendanceLog = AttendanceRecord;
export type PaymentRecord = PaymentTransaction;
export type DailyClosingRecord = DailyClosing;

export interface SequenceCounters {
  receipts: Record<string, number>;
  studentCodes: Record<string, number>;
}

export interface Expense {
  id: string;
  tenantId: string;
  category: ExpenseCategory;
  amount: number;
  amountPaise: number;
  date: string; // YYYY-MM-DD
  reference?: string;
  description: string;
  recordedBy: string;
}

export type AuditAction =
  | 'ADMISSION'
  | 'PAYMENT'
  | 'RENEWAL'
  | 'PAUSE'
  | 'RESUME'
  | 'SEAT_REASSIGN'
  | 'SEAT_BLOCK'
  | 'SEAT_UNBLOCK'
  | 'REFUND'
  | 'EXPENSE_RECORD'
  | 'SETTINGS_UPDATE'
  | 'CHECK_IN'
  | 'CHECK_OUT'
  | 'QR_SCAN_CHECK_IN'
  | 'QR_SCAN_CHECK_OUT'
  | 'DAILY_CLOSING_COMMITTED'
  | 'VIEW_STUDENT_PII'
  | 'PLAN_CHANGE'
  | 'MEMBERSHIP_CANCEL'
  | 'PLAN_CATALOGUE_UPDATE'
  | 'WHATSAPP_REMINDER'
  | 'PAUSE_REQUEST'
  | 'BACKDATED_ENTRY'
  | 'DASHBOARD_PREFS_UPDATE'
  | 'DEPOSIT_LEDGER'
  | 'LEAD_CREATE'
  | 'LEAD_UPDATE'
  | 'LEAD_STAGE_CHANGE'
  | 'LEAD_CONVERT'
  | 'LEAD_DELETE'
  | 'VIEW_LEAD_PII'
  | 'LEAD_CONFIG_UPDATE'
  | 'STUDENT_OTP_REQUEST'
  | 'STUDENT_OTP_VERIFY'
  | 'STUDENT_OTP_LOCKOUT'
  | 'STUDENT_PASSWORD_LOGIN'
  | 'STUDENT_PASSWORD_SET'
  | 'STUDENT_SESSION_REVOKED'
  | 'SECURITY_DEVICE_LIMIT_BLOCKED'
  | 'STUDENT_APP_ACCESS_UPDATE'
  | 'STUDENT_APP_SETTINGS_UPDATE'
  | 'STUDENT_REQUEST_CREATE'
  | 'STUDENT_REQUEST_UPDATE'
  | 'STUDENT_ONLINE_PAYMENT'
  | 'STUDENT_NOTICE_PUBLISH'
  | 'STUDENT_ERASURE_REQUEST'
  | 'SECURITY_PROXY_CHECKIN_SUSPECTED';

export interface DepositLedgerEntry {
  id: string;
  tenantId: string;
  studentId: string;
  type: 'COLLECTED' | 'REFUNDED' | 'ADJUSTED' | 'FORFEITED';
  amountPaise: number;
  balanceAfterPaise: number;
  method?: PaymentMethod;
  paymentId?: string;
  reason?: string;
  recordedBy?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  tenantId: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: AuditAction;
  entityType: 'STUDENT' | 'MEMBERSHIP' | 'SEAT' | 'PAYMENT' | 'EXPENSE' | 'TENANT' | 'DAILY_CLOSING' | 'ATTENDANCE' | 'LEAD';
  entityId: string;
  timestamp: string; // ISO
  details: string;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  reason?: string;
}

export interface SeatAssignment {
  id: string;
  tenantId: string;
  seatId: string;
  seatCode: string;
  studentId: string;
  studentName: string;
  membershipId: string;
  shiftId: string;
  shiftCode: ShiftCode;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'REASSIGNED';
  assignedAt: string;
  releasedAt?: string;
  reassignedToSeatId?: string;
}

export interface PauseRecord {
  id: string;
  tenantId: string;
  membershipId: string;
  studentId: string;
  studentName?: string;
  pauseStartDate: string;
  expectedResumeDate: string;
  actualResumeDate?: string;
  reason: string;
  remainingDaysAtPause: number;
  status: 'REQUESTED' | 'ACTIVE' | 'RESUMED' | 'REJECTED';
  requestedBy?: string;
  approvedBy: string;
  createdAt: string;
}

export interface ReminderLog {
  id: string;
  tenantId: string;
  studentId: string;
  studentName: string;
  membershipId?: string;
  kind: 'EXPIRY' | 'DUES' | 'OVERSTAY' | 'GENERAL';
  locale: 'en' | 'hi' | 'mr';
  channel: 'WHATSAPP';
  providerId?: string;
  sentBy: string;
  sentAt: string;
}

export interface IdempotencyRecord {
  key: string;
  tenantId: string;
  scope: string;
  requestHash?: string;
  statusCode: number;
  responseBody: Record<string, unknown>;
  createdAt: string;
  expiresAt: string;
}

export interface ConsentRecord {
  id: string;
  tenantId: string;
  studentId: string;
  purpose:
    | 'ADMISSION_RULES'
    | 'PRIVACY_NOTICE'
    | 'GUARDIAN_CONSENT'
    | 'WHATSAPP_SERVICE'
    | 'WHATSAPP_MARKETING'
    | 'ATTENDANCE_LOCATION'
    | 'PHOTO_DOCUMENTS';
  noticeVersion: string;
  givenBy: string;
  isGuardian: boolean;
  guardianPhone?: string;
  givenAt: string;
  withdrawnAt?: string;
}

export interface LeadRequest {
  id: string;
  type: 'TRIAL_SIGNUP' | 'DEMO_REQUEST' | 'CONTACT';
  status: 'NEW' | 'CONTACTED' | 'CONVERTED' | 'ARCHIVED';
  fullName: string;
  libraryName: string;
  city: string;
  phone: string;
  email?: string;
  seatCount: string;
  planInterest: string;
  notes?: string;
  tenantId?: string;
  createdAt: string;
}

export type LeadOutcome = 'OPEN' | 'WON' | 'LOST';
export type LeadPriority = 'HOT' | 'WARM' | 'COLD';
export type LeadActivityType =
  | 'CREATED'
  | 'CALL'
  | 'WHATSAPP'
  | 'VISIT'
  | 'STAGE_CHANGE'
  | 'NOTE'
  | 'TASK_DONE'
  | 'SEAT_HOLD'
  | 'WAITLIST'
  | 'CONVERTED'
  | 'LOST'
  | 'REOPENED'
  | 'MERGED'
  | 'ASSIGNED'
  | 'PII_UNMASKED';
export type LeadTaskKind = 'CALL' | 'WHATSAPP' | 'VISIT' | 'TRIAL' | 'FOLLOW_UP';
export type LeadTaskStatus = 'OPEN' | 'DONE' | 'CANCELLED';

export interface LeadStageConfig {
  id: string;
  label: string;
  colorTone: 'neutral' | 'accent' | 'ok' | 'warn' | 'bad';
  order: number;
  enabled: boolean;
  isTerminal?: 'WON' | 'LOST' | null;
}

export interface LeadCustomFieldDef {
  id: string;
  label: string;
  type: 'text' | 'select' | 'date';
  options?: string[];
  required?: boolean;
  showInQuickAdd?: boolean;
  enabled: boolean;
}

export interface LeadMessageTemplate {
  id: string;
  key: string;
  name: string;
  purpose: string;
  bodies: {
    en: string;
    hi: string;
    mr: string;
  };
}

export interface LeadPlaybookToggles {
  autoAssignMode: 'CREATOR' | 'SPECIFIC_STAFF' | 'ROUND_ROBIN';
  autoAssignStaffId?: string;
  roundRobinCursor?: number;
  autoCreateFirstTask: boolean;
  firstTaskDelayPreset: '1H' | '2H' | 'EVENING' | 'NEXT_MORNING';
  staleAlertEnabled: boolean;
  staleAfterDays: number;
  visitReminderEnabled: boolean;
  seatHoldExpiryAlertEnabled: boolean;
  referralAutoRewardEnabled: boolean;
  referralRewardPaise: number;
}

export interface LeadsConfig {
  preset: 'SIMPLE_DESK' | 'EXAM_SEASON' | 'MULTI_BRANCH' | 'CUSTOM';
  stages: LeadStageConfig[];
  sources: string[];
  categories: string[];
  lostReasons: string[];
  customFields: LeadCustomFieldDef[];
  templates: LeadMessageTemplate[];
  playbooks: LeadPlaybookToggles;
  retentionMonths: number;
}

export interface StudentLead {
  id: string;
  tenantId: string;
  branchId?: string;
  leadCode: string;
  fullName: string;
  phone: string; // normalized 10-digit for dedup & messaging
  rawPhone?: string;
  altPhone?: string;
  email?: string;
  stage: string;
  outcome: LeadOutcome;
  lostReason?: string;
  source: string;
  sourceCampaign?: string;
  referrerStudentId?: string;
  priority: LeadPriority;
  score: number;
  preferredShiftId?: string;
  preferredShiftName?: string;
  preferredSeatType?: string;
  preferredZone?: string;
  preferredPlanId?: string;
  examGoal?: string;
  expectedJoinDate?: string; // YYYY-MM-DD
  budgetPaise?: number;
  assignedStaffId?: string;
  assignedStaffName?: string;
  nextActionType?: LeadTaskKind | 'ADMISSION';
  nextActionAt?: string; // ISO
  lastContactedAt?: string; // ISO
  visitScheduledAt?: string; // ISO
  visitedAt?: string; // ISO
  seatHoldId?: string;
  waitlistEntryId?: string;
  convertedStudentId?: string;
  convertedAt?: string;
  notes?: string;
  customFields?: Record<string, string>;
  whatsappOptIn?: boolean;
  consentGivenAt?: string;
  privacyNoticeVersion?: string;
  isMinorSuspected?: boolean;
  guardianPhone?: string;
  isArchived?: boolean;
  archivedAt?: string;
  createdByUserId?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface LeadActivity {
  id: string;
  tenantId: string;
  branchId?: string;
  leadId: string;
  type: LeadActivityType;
  outcome?: string;
  summary: string;
  metadata?: Record<string, unknown>;
  actorUserId?: string;
  actorName?: string;
  createdAt: string;
}

export interface LeadTask {
  id: string;
  tenantId: string;
  branchId?: string;
  leadId: string;
  title: string;
  kind: LeadTaskKind;
  dueAt: string; // ISO
  assignedStaffId?: string;
  assignedStaffName?: string;
  status: LeadTaskStatus;
  completedAt?: string;
  completedBy?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export type OtpChannel = 'WHATSAPP' | 'SMS';

export interface OtpChallenge {
  id: string;
  phoneHash: string;
  tenantId?: string;
  codeHash: string;
  channel: OtpChannel;
  attempts: number;
  maxAttempts: number;
  sentAt: string;
  expiresAt: string;
  usedAt?: string;
  ipHash?: string;
  providerMessageId?: string;
}

export interface StudentSession {
  id: string;
  studentId: string;
  tenantId: string;
  phone: string;
  role?: 'STUDENT' | 'GUARDIAN';
  guardianLinkId?: string;
  deviceId: string;
  deviceLabel: string;
  userAgentHash: string;
  city?: string;
  sharedDevice?: boolean;
  lastOtpAt: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt?: string;
  revokedBy?: string;
  revokeReason?: string;
}

export interface StudentDevice {
  id: string;
  studentId: string;
  tenantId: string;
  label: string;
  userAgentHash: string;
  trusted: boolean;
  pushToken?: string;
  city?: string;
  lastSeenAt: string;
  createdAt: string;
}

export interface ActivationLink {
  id: string;
  studentId: string;
  tenantId: string;
  kind?: 'STAFF_INVITE' | 'JOIN_HANDOFF';
  tokenHash: string;
  expiresAt: string;
  usedAt?: string;
  createdBy: string;
  createdAt: string;
}

export type StudentRequestType =
  | 'PAUSE_PASS'
  | 'RESUME_EARLY'
  | 'SEAT_CHANGE'
  | 'SHIFT_CHANGE'
  | 'RENEW'
  | 'LOCKER'
  | 'UPDATE_DETAILS'
  | 'ATTENDANCE_CORRECTION'
  | 'REFUND'
  | 'COMPLAINT'
  | 'LEAVE_LIBRARY';

export type StudentRequestStatus =
  | 'SENT'
  | 'SEEN'
  | 'APPROVED'
  | 'DECLINED'
  | 'DONE'
  | 'WITHDRAWN';

export interface StudentRequestComment {
  id: string;
  requestId: string;
  authorType: 'STUDENT' | 'STAFF' | 'SYSTEM';
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface StudentRequest {
  id: string;
  tenantId: string;
  branchId?: string;
  studentId: string;
  studentCode?: string;
  studentName?: string;
  type: StudentRequestType;
  status: StudentRequestStatus;
  title: string;
  payload: Record<string, unknown>;
  comments: StudentRequestComment[];
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  reason?: string;
  slaRemindedAt?: string;
  linkedTicketId?: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface StudentAppFeatureToggles {
  onlinePayment: boolean;
  upiQrFallback: boolean;
  coupons: boolean;
  referrals: boolean;
  seatChange: boolean;
  pausePass: boolean;
  shiftChange: boolean;
  lockerRequests: boolean;
  documentsUpload: boolean;
  studyTimer: boolean;
  streaks: boolean;
  seatView: boolean;
  notices: boolean;
}

export interface StudentAppSettings {
  tenantId: string;
  enabled: boolean;
  disabledMessage?: string;
  allowedOtpChannels: OtpChannel[];
  maxDevicesPerStudent?: number;
  sessionDaysRemembered: number;
  requirePinOrPasskey: boolean;
  qrCheckInMode: 'LIVE_SCREEN' | 'STATIC_POSTER' | 'BOTH';
  secondCheckMode: 'NONE' | 'WIFI' | 'LOCATION' | 'STAFF_CONFIRM';
  allowedWifiSsids?: string[];
  branchLatLng?: { lat: number; lng: number };
  geofenceRadiusMeters: number;
  autoCheckoutGraceMinutes: number;
  features: StudentAppFeatureToggles;
  approvalRules: {
    pauseMaxAutoDays: number;
    autoApprovePause: boolean;
    autoApproveSeatChange: boolean;
    frontDeskMaxRefundPaise: number;
  };
  requestSlaHours: number;
  quietHours: {
    startHourIst: number;
    endHourIst: number;
    weeklyNonServiceCap: number;
    absentDaysTrigger: number | null;
  };
  branding: {
    displayName?: string;
    logoUrl?: string;
    welcomeText?: string;
    deskPhone?: string;
    whatsappNumber?: string;
  };
  languages: {
    defaultLocale: 'en' | 'hi' | 'mr';
    enabled: Array<'en' | 'hi' | 'mr'>;
  };
  paymentGateway: {
    enabled: boolean;
    provider: 'RAZORPAY' | 'CASHFREE' | 'SANDBOX';
    keyId?: string;
    keySecretEnc?: string;
    webhookSecretEnc?: string;
    upiId?: string;
    upiQrDirectEnabled: boolean;
    allowPartPayment: boolean;
    highValueStepUpPaise: number;
    allowCouponStacking: boolean;
  };
  retention: {
    idDocDeleteAfterDays: number;
    dataFiduciaryName?: string;
    grievanceContact?: string;
    dpoName?: string;
  };
  updatedAt?: string;
}

export interface Notice {
  id: string;
  tenantId: string;
  branchId?: string;
  title: string;
  body: string;
  category?: 'GENERAL' | 'HOLIDAY' | 'EXAM' | 'MAINTENANCE';
  audienceShiftId?: string;
  audienceBranchId?: string;
  publishAt: string;
  expiresAt?: string;
  createdBy: string;
  readByStudentIds: string[];
  createdAt: string;
}

export interface NotificationLog {
  id: string;
  tenantId: string;
  studentId: string;
  recipientPhoneMasked: string;
  event: string;
  channel: 'WHATSAPP' | 'SMS' | 'IN_APP' | 'PUSH';
  locale: 'en' | 'hi' | 'mr';
  template: string;
  title: string;
  body: string;
  status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'SKIPPED_QUIET' | 'SKIPPED_CAP' | 'SKIPPED_CONSENT';
  isServiceEvent?: boolean;
  providerId?: string;
  errorReason?: string;
  readAt?: string;
  sentAt: string;
}

export interface PaymentOrder {
  id: string;
  tenantId: string;
  studentId: string;
  membershipId?: string;
  kind: 'DUES' | 'RENEWAL' | 'ADMISSION';
  planId?: string;
  shiftId?: string;
  couponCode?: string;
  discountPaise: number;
  baseFeePaise: number;
  depositPaise?: number;
  lockerPaise?: number;
  lateFeePaise?: number;
  amountPaise: number;
  gatewayProvider: 'RAZORPAY' | 'CASHFREE' | 'SANDBOX' | 'UPI_DIRECT';
  gatewayOrderId: string;
  idempotencyKey: string;
  status: 'CREATED' | 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  utrSubmitted?: string;
  paidAt?: string;
  failureReason?: string;
  receiptNo?: string;
  paymentId?: string;
  reconciliationTaskCreated?: boolean;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface GuardianLink {
  id: string;
  tenantId: string;
  studentId: string;
  name: string;
  phone: string;
  canPay: boolean;
  canView: boolean;
  verifiedAt?: string;
  createdAt: string;
}

export interface WebAuthnCredential {
  id: string;
  studentId: string;
  tenantId: string;
  deviceId: string;
  credentialId: string;
  publicKeyPem: string;
  label: string;
  createdAt: string;
}

export interface ErasureRequest {
  id: string;
  tenantId: string;
  studentId: string;
  studentCode: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'COMPLETED';
  blockedDueAmountPaise: number;
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
  createdAt: string;
}

export interface StudySpaceDatabase {
  tenants?: Tenant[];
  leads?: LeadRequest[];
  studentLeads?: StudentLead[];
  leadActivities?: LeadActivity[];
  leadTasks?: LeadTask[];
  otpChallenges?: OtpChallenge[];
  studentSessions?: StudentSession[];
  studentDevices?: StudentDevice[];
  activationLinks?: ActivationLink[];
  studentRequests?: StudentRequest[];
  notices?: Notice[];
  notificationLogs?: NotificationLog[];
  paymentOrders?: PaymentOrder[];
  guardianLinks?: GuardianLink[];
  webAuthnCredentials?: WebAuthnCredential[];
  erasureRequests?: ErasureRequest[];
  studentAppSettings?: StudentAppSettings[];
  branches?: Branch[];
  users?: User[];
  consentRecords?: ConsentRecord[];
  seats: Seat[];
  students: Student[];
  memberships: Membership[];
  attendances: AttendanceRecord[];
  attendance: AttendanceRecord[];
  payments: PaymentTransaction[];
  activeSessions: ActiveSession[];
  dailyClosings: DailyClosing[];
  shifts: Shift[];
  plans: MembershipPlan[];
  seatAssignments?: SeatAssignment[];
  roomLayouts?: RoomLayout[];
  lockers?: Locker[];
  waitlist?: WaitlistEntry[];
  expenses?: Expense[];
  auditLogs?: AuditLog[];
  pauseRecords?: PauseRecord[];
  reminderLogs?: ReminderLog[];
  dailySummaries?: DailyBranchSummary[];
  focusEvents?: FocusEvent[];
  depositLedger?: DepositLedgerEntry[];
  idempotencyRecords?: IdempotencyRecord[];
  counters?: SequenceCounters;
  lastUpdated: string;
}
