import crypto from "crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "./db";
import type {
  ActivationLink,
  GuardianLink,
  OtpChallenge,
  OtpChannel,
  Student,
  StudentDevice,
  StudentSession,
  StudySpaceDatabase,
} from "@/types";
import { getStudentAppSettings } from "./domain/tenant-meta";

export const STUDENT_SESSION_COOKIE_NAME = "studyspace_student_session";
export const STUDENT_OTP_COOKIE_NAME = "studyspace_student_otp";
export const STUDENT_CHOOSER_COOKIE_NAME = "studyspace_student_chooser";
export const STUDENT_DEVICE_COOKIE_NAME = "studyspace_student_device";
export const STUDENT_DEVICE_PREF_COOKIE_NAME = "studyspace_student_profile_pref";
export const STUDENT_JOIN_VERIFIED_COOKIE_NAME = "studyspace_join_verified";

const STUDENT_SESSION_DEFAULT_DAYS = 30;
const STUDENT_SESSION_SHARED_SECONDS = 60 * 60 * 12; // 12 hours on shared/public devices
const STUDENT_OTP_TTL_SECONDS = 60 * 5; // 5 minutes
const ACTIVATION_LINK_TTL_DAYS = 30;

export interface StudentSessionPayload {
  sessionId?: string;
  studentId: string;
  tenantId: string;
  phone: string;
  role?: "STUDENT" | "GUARDIAN";
  guardianLinkId?: string;
  iat: number;
  exp: number;
  kid?: string;
}

interface StudentOtpChallengeCookie {
  challengeId?: string;
  phone: string;
  tenantId?: string;
  codeHash?: string;
  exp: number;
  kid?: string;
}

export interface StudentChooserTokenPayload {
  phone: string;
  challengeId: string;
  profiles: Array<{
    studentId: string;
    tenantId: string;
    role: "STUDENT" | "GUARDIAN";
    guardianLinkId?: string;
  }>;
  exp: number;
  kid?: string;
}

function getStudentSessionSecrets(): { current: string; fallbacks: string[]; kid: string } {
  const current =
    process.env.STUDENT_SESSION_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.AUTH_SESSION_SECRET ||
    process.env.QR_TOKEN_SECRET;

  if (!current || !current.trim()) {
    if (process.env.NODE_ENV === "production" && !process.env.VITEST) {
      throw new Error("STUDENT_SESSION_SECRET or SESSION_SECRET must be configured in production.");
    }
    return {
      current: "studyspace-dev-student-session-secret-change-in-production",
      fallbacks: [],
      kid: "v1",
    };
  }

  const prev = process.env.STUDENT_SESSION_PREV_SECRET || process.env.SESSION_PREV_SECRET;
  return {
    current: current.trim(),
    fallbacks: prev && prev.trim() ? [prev.trim()] : [],
    kid: process.env.STUDENT_KEY_ID || "v1",
  };
}

function getStudentOtpSecrets(): { current: string; fallbacks: string[]; kid: string } {
  const current =
    process.env.STUDENT_OTP_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.AUTH_SESSION_SECRET ||
    process.env.QR_TOKEN_SECRET;

  if (!current || !current.trim()) {
    if (process.env.NODE_ENV === "production" && !process.env.VITEST) {
      throw new Error("STUDENT_OTP_SECRET or SESSION_SECRET must be configured in production.");
    }
    return {
      current: "studyspace-dev-student-otp-secret-change-in-production",
      fallbacks: [],
      kid: "v1",
    };
  }

  const prev = process.env.STUDENT_OTP_PREV_SECRET;
  return {
    current: current.trim(),
    fallbacks: prev && prev.trim() ? [prev.trim()] : [],
    kid: process.env.STUDENT_KEY_ID || "v1",
  };
}

function signWithKey(
  data: unknown,
  secrets: { current: string; kid: string }
): string {
  const withKid =
    data && typeof data === "object" && !Array.isArray(data)
      ? { ...(data as Record<string, unknown>), kid: secrets.kid }
      : data;
  const encoded = Buffer.from(JSON.stringify(withKid), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", secrets.current)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyWithSecrets<T>(
  token: string,
  secrets: { current: string; fallbacks: string[] }
): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const candidates = [secrets.current, ...secrets.fallbacks];
  for (const secret of candidates) {
    const expected = crypto
      .createHmac("sha256", secret)
      .update(encoded)
      .digest("base64url");
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
      try {
        return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function hashPhone(phone: string): string {
  const secrets = getStudentOtpSecrets();
  return crypto
    .createHmac("sha256", secrets.current)
    .update(`phone:${normalizeIndianPhone(phone)}`)
    .digest("hex");
}

export function hashIpAddress(ip: string): string {
  const secrets = getStudentOtpSecrets();
  return crypto.createHmac("sha256", secrets.current).update(`ip:${ip}`).digest("hex").slice(0, 24);
}

export function hashOtpCode(phone: string, code: string): string {
  const secrets = getStudentOtpSecrets();
  return crypto
    .createHmac("sha256", secrets.current)
    .update(`${normalizeIndianPhone(phone)}:${code.trim()}`)
    .digest("hex");
}

export function extractClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

export function parseDeviceLabel(userAgent: string | null): string {
  const ua = userAgent || "";
  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = "Safari";

  let os = "Phone";
  if (/Android/i.test(ua)) os = "Android";
  else if (/iPhone/i.test(ua)) os = "iPhone";
  else if (/iPad/i.test(ua)) os = "iPad";
  else if (/Mac OS/i.test(ua)) os = "Mac";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Linux/i.test(ua)) os = "Linux";

  return `${browser} on ${os}`;
}

export function hashUserAgent(userAgent: string | null): string {
  return crypto
    .createHash("sha256")
    .update(userAgent || "unknown-ua")
    .digest("hex")
    .slice(0, 24);
}

/**
 * Legacy helper preserved for tests/backward compat: creates a signed challenge cookie token.
 */
export function createOtpChallengeToken(
  phone: string,
  tenantId?: string,
  code?: string,
  challengeId?: string
): string {
  const challenge: StudentOtpChallengeCookie = {
    ...(challengeId ? { challengeId } : {}),
    phone: normalizeIndianPhone(phone),
    ...(tenantId ? { tenantId } : {}),
    ...(code ? { codeHash: hashOtpCode(phone, code) } : {}),
    exp: Math.floor(Date.now() / 1000) + STUDENT_OTP_TTL_SECONDS,
  };
  return signWithKey(challenge, getStudentOtpSecrets());
}

/**
 * Verifies a stateless challenge cookie (when challengeId wasn't stored in DB) OR decodes challengeId.
 */
export function parseOtpChallengeCookie(token: string): StudentOtpChallengeCookie | null {
  const parsed = verifyWithSecrets<StudentOtpChallengeCookie>(token, getStudentOtpSecrets());
  if (!parsed || parsed.exp < Math.floor(Date.now() / 1000)) return null;
  return parsed;
}

export function verifyOtpChallengeToken(
  token: string,
  phone: string,
  code: string
): { valid: boolean; tenantId?: string } {
  const parsed = parseOtpChallengeCookie(token);
  if (!parsed || parsed.phone !== normalizeIndianPhone(phone) || !parsed.codeHash) {
    return { valid: false };
  }
  const candidateHash = hashOtpCode(phone, code);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(parsed.codeHash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false };
  }
  return { valid: true, tenantId: parsed.tenantId };
}

export function createDbOtpChallenge(
  db: StudySpaceDatabase,
  params: {
    phone: string;
    code: string;
    channel: OtpChannel;
    tenantId?: string;
    ipHash?: string;
    providerMessageId?: string;
  }
): OtpChallenge {
  const now = Date.now();
  const cleanPhone = normalizeIndianPhone(params.phone);
  const pHash = hashPhone(cleanPhone);

  // Supersede previous unused challenges for this phone hash so each resend invalidates prior OTPs (ST-A04)
  db.otpChallenges = (db.otpChallenges || []).map((ch) => {
    if (ch.phoneHash === pHash && !ch.usedAt && Date.parse(ch.expiresAt) > now) {
      return { ...ch, usedAt: new Date(now).toISOString() };
    }
    return ch;
  });

  const challenge: OtpChallenge = {
    id: `otpc-${now}-${crypto.randomUUID().slice(0, 8)}`,
    phoneHash: pHash,
    ...(params.tenantId ? { tenantId: params.tenantId } : {}),
    codeHash: hashOtpCode(cleanPhone, params.code),
    channel: params.channel,
    attempts: 0,
    maxAttempts: 5,
    sentAt: new Date(now).toISOString(),
    expiresAt: new Date(now + STUDENT_OTP_TTL_SECONDS * 1000).toISOString(),
    ipHash: params.ipHash,
    providerMessageId: params.providerMessageId,
  };

  db.otpChallenges = [challenge, ...(db.otpChallenges || [])].slice(0, 500);
  return challenge;
}

export function verifyDbOtpChallenge(
  db: StudySpaceDatabase,
  params: {
    challengeId: string;
    phone: string;
    code: string;
  }
): {
  ok: boolean;
  reason?: "NOT_FOUND" | "EXPIRED" | "USED" | "LOCKED" | "MISMATCH";
  attemptsLeft?: number;
  challenge?: OtpChallenge;
} {
  const cleanPhone = normalizeIndianPhone(params.phone);
  const pHash = hashPhone(cleanPhone);
  const list = db.otpChallenges || [];
  const idx = list.findIndex((c) => c.id === params.challengeId && c.phoneHash === pHash);
  if (idx === -1) {
    return { ok: false, reason: "NOT_FOUND" };
  }

  const ch = list[idx];
  const now = Date.now();
  if (ch.usedAt) {
    return { ok: false, reason: "USED" };
  }
  if (Date.parse(ch.expiresAt) <= now) {
    return { ok: false, reason: "EXPIRED" };
  }
  if (ch.attempts >= ch.maxAttempts) {
    return { ok: false, reason: "LOCKED", attemptsLeft: 0 };
  }

  const candidateHash = hashOtpCode(cleanPhone, params.code);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(ch.codeHash, "hex");
  const matches = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!matches) {
    const nextAttempts = ch.attempts + 1;
    const locked = nextAttempts >= ch.maxAttempts;
    list[idx] = {
      ...ch,
      attempts: nextAttempts,
      ...(locked ? { usedAt: new Date(now).toISOString() } : {}),
    };
    db.otpChallenges = list;
    return {
      ok: false,
      reason: locked ? "LOCKED" : "MISMATCH",
      attemptsLeft: Math.max(0, ch.maxAttempts - nextAttempts),
    };
  }

  // Mark challenge single-use upon successful code verification (ST-A02)
  list[idx] = { ...ch, usedAt: new Date(now).toISOString() };
  db.otpChallenges = list;
  return { ok: true, challenge: list[idx] };
}

export function createChooserToken(payload: Omit<StudentChooserTokenPayload, "exp" | "kid">): string {
  const full: StudentChooserTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 60 * 10, // 10 min to choose profile
  };
  return signWithKey(full, getStudentOtpSecrets());
}

export function verifyChooserToken(token: string): StudentChooserTokenPayload | null {
  const parsed = verifyWithSecrets<StudentChooserTokenPayload>(token, getStudentOtpSecrets());
  if (!parsed || parsed.exp < Math.floor(Date.now() / 1000)) return null;
  return parsed;
}

export interface JoinVerifiedTokenPayload {
  phone: string;
  branchCode: string;
  exp: number;
  kid?: string;
}

export function createJoinVerifiedToken(phone: string, branchCode: string): string {
  const full: JoinVerifiedTokenPayload = {
    phone: normalizeIndianPhone(phone),
    branchCode: branchCode.trim().toUpperCase(),
    exp: Math.floor(Date.now() / 1000) + 60 * 30,
  };
  return signWithKey(full, getStudentOtpSecrets());
}

export function verifyJoinVerifiedToken(
  request: Request,
  expectedBranchCode?: string
): JoinVerifiedTokenPayload | null {
  const raw = parseCookieFromRequest(request, STUDENT_JOIN_VERIFIED_COOKIE_NAME);
  if (!raw) return null;
  const parsed = verifyWithSecrets<JoinVerifiedTokenPayload>(raw, getStudentOtpSecrets());
  if (!parsed || parsed.exp < Math.floor(Date.now() / 1000)) return null;
  if (
    expectedBranchCode &&
    parsed.branchCode.toUpperCase() !== expectedBranchCode.trim().toUpperCase()
  ) {
    return null;
  }
  return parsed;
}

export function createStudentSessionToken(payload: {
  sessionId?: string;
  studentId: string;
  tenantId: string;
  phone: string;
  role?: "STUDENT" | "GUARDIAN";
  guardianLinkId?: string;
  ttlSeconds?: number;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const ttl = payload.ttlSeconds ?? STUDENT_SESSION_DEFAULT_DAYS * 86400;
  const full: StudentSessionPayload = {
    ...(payload.sessionId ? { sessionId: payload.sessionId } : {}),
    studentId: payload.studentId,
    tenantId: payload.tenantId,
    phone: normalizeIndianPhone(payload.phone),
    ...(payload.role ? { role: payload.role } : {}),
    ...(payload.guardianLinkId ? { guardianLinkId: payload.guardianLinkId } : {}),
    iat: now,
    exp: now + ttl,
  };
  return signWithKey(full, getStudentSessionSecrets());
}

export function createDbStudentSession(
  db: StudySpaceDatabase,
  params: {
    studentId: string;
    tenantId: string;
    phone: string;
    request: Request;
    sharedDevice?: boolean;
    role?: "STUDENT" | "GUARDIAN";
    guardianLinkId?: string;
    existingDeviceId?: string;
  }
): { session: StudentSession; token: string; deviceId: string } {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const settings = getStudentAppSettings(db, params.tenantId);
  const rememberedSeconds = Math.max(1, settings.sessionDaysRemembered) * 86400;
  const ttlSeconds = params.sharedDevice ? STUDENT_SESSION_SHARED_SECONDS : rememberedSeconds;

  const ua = params.request.headers.get("user-agent");
  const uaHash = hashUserAgent(ua);
  const label = parseDeviceLabel(ua);
  const cityHeader =
    params.request.headers.get("x-vercel-ip-city") ||
    params.request.headers.get("cf-ipcity") ||
    undefined;

  let deviceId =
    params.existingDeviceId ||
    parseCookieFromRequest(params.request, STUDENT_DEVICE_COOKIE_NAME) ||
    `dev-${crypto.randomUUID().slice(0, 10)}`;

  const role = params.role ?? "STUDENT";
  if (role === "STUDENT") {
    const existingDevices = db.studentDevices || [];
    const matchIdx = existingDevices.findIndex(
      (d) => d.id === deviceId && d.studentId === params.studentId && d.tenantId === params.tenantId
    );
    const deviceRecord: StudentDevice = {
      id: deviceId,
      studentId: params.studentId,
      tenantId: params.tenantId,
      label,
      userAgentHash: uaHash,
      trusted: true,
      city: cityHeader ? decodeURIComponent(cityHeader) : undefined,
      lastSeenAt: nowIso,
      createdAt: matchIdx !== -1 ? existingDevices[matchIdx].createdAt : nowIso,
    };
    if (matchIdx !== -1) {
      existingDevices[matchIdx] = { ...existingDevices[matchIdx], ...deviceRecord };
    } else {
      existingDevices.unshift(deviceRecord);
    }
    db.studentDevices = existingDevices;
  }

  const sessionId = `stusess-${nowMs}-${crypto.randomUUID().slice(0, 8)}`;
  const session: StudentSession = {
    id: sessionId,
    studentId: params.studentId,
    tenantId: params.tenantId,
    phone: normalizeIndianPhone(params.phone),
    role,
    ...(params.guardianLinkId ? { guardianLinkId: params.guardianLinkId } : {}),
    deviceId,
    deviceLabel: label,
    userAgentHash: uaHash,
    ...(cityHeader ? { city: decodeURIComponent(cityHeader) } : {}),
    sharedDevice: Boolean(params.sharedDevice),
    lastOtpAt: nowIso,
    createdAt: nowIso,
    lastSeenAt: nowIso,
    expiresAt: new Date(nowMs + ttlSeconds * 1000).toISOString(),
  };

  db.studentSessions = [session, ...(db.studentSessions || [])].slice(0, 800);

  const token = createStudentSessionToken({
    sessionId,
    studentId: params.studentId,
    tenantId: params.tenantId,
    phone: params.phone,
    role: session.role,
    guardianLinkId: session.guardianLinkId,
    ttlSeconds,
  });

  return { session, token, deviceId };
}

export function revokeAllStudentSessionsInDb(
  db: StudySpaceDatabase,
  studentId: string,
  meta: { revokedBy: string; reason: string; exceptSessionId?: string }
): number {
  const nowIso = new Date().toISOString();
  let count = 0;
  db.studentSessions = (db.studentSessions || []).map((s) => {
    if (
      s.studentId === studentId &&
      !s.revokedAt &&
      (!meta.exceptSessionId || s.id !== meta.exceptSessionId)
    ) {
      count += 1;
      return {
        ...s,
        revokedAt: nowIso,
        revokedBy: meta.revokedBy,
        revokeReason: meta.reason,
      };
    }
    return s;
  });
  return count;
}

export function getRegisteredStudentDevices(
  db: StudySpaceDatabase,
  studentId: string,
  tenantId: string
): StudentDevice[] {
  return (db.studentDevices || [])
    .filter((d) => d.studentId === studentId && d.tenantId === tenantId)
    .sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt));
}

export function getEffectiveStudentDeviceLimit(
  db: StudySpaceDatabase,
  student: Student,
  tenantId: string
): number {
  const settings = getStudentAppSettings(db, tenantId);
  const libraryDefault = Math.max(1, Math.min(10, settings.maxDevicesPerStudent ?? 1));
  if (typeof student.maxDevicesAllowed === "number" && student.maxDevicesAllowed >= 1) {
    return Math.min(10, Math.round(student.maxDevicesAllowed));
  }
  return libraryDefault;
}

export function resolveStudentDeviceAdmission(params: {
  db: StudySpaceDatabase;
  student: Student;
  tenantId: string;
  request: Request;
}): {
  allowed: boolean;
  deviceId: string;
  isKnownDevice: boolean;
  registeredCount: number;
  limit: number;
  registeredLabels: string[];
  error?: string;
} {
  const { db, student, tenantId, request } = params;
  const cookieDeviceId = parseCookieFromRequest(request, STUDENT_DEVICE_COOKIE_NAME);
  const registered = getRegisteredStudentDevices(db, student.id, tenantId);
  const limit = getEffectiveStudentDeviceLimit(db, student, tenantId);
  const registeredLabels = registered.map((d) => d.label);

  if (cookieDeviceId && registered.some((d) => d.id === cookieDeviceId)) {
    return {
      allowed: true,
      deviceId: cookieDeviceId,
      isKnownDevice: true,
      registeredCount: registered.length,
      limit,
      registeredLabels,
    };
  }

  if (registered.length >= limit) {
    const labelSummary = registeredLabels.slice(0, 2).join(", ");
    return {
      allowed: false,
      deviceId: cookieDeviceId || "",
      isKnownDevice: false,
      registeredCount: registered.length,
      limit,
      registeredLabels,
      error: `Device limit reached (${registered.length}/${limit} linked${labelSummary ? `: ${labelSummary}` : ""}). Ask the library operator to allow another device or reset your registered devices.`,
    };
  }

  return {
    allowed: true,
    deviceId: cookieDeviceId || `dev-${crypto.randomUUID().slice(0, 10)}`,
    isKnownDevice: false,
    registeredCount: registered.length,
    limit,
    registeredLabels,
  };
}

export function removeRegisteredStudentDeviceInDb(
  db: StudySpaceDatabase,
  params: { studentId: string; tenantId: string; deviceId: string; revokedBy: string }
): { removedDevice: boolean; revokedSessions: number } {
  const before = (db.studentDevices || []).length;
  db.studentDevices = (db.studentDevices || []).filter(
    (d) => !(d.id === params.deviceId && d.studentId === params.studentId && d.tenantId === params.tenantId)
  );
  const removedDevice = (db.studentDevices || []).length < before;

  const nowIso = new Date().toISOString();
  let revokedSessions = 0;
  db.studentSessions = (db.studentSessions || []).map((s) => {
    if (
      s.studentId === params.studentId &&
      s.tenantId === params.tenantId &&
      s.deviceId === params.deviceId &&
      !s.revokedAt
    ) {
      revokedSessions++;
      return {
        ...s,
        revokedAt: nowIso,
        revokedBy: params.revokedBy,
        revokeReason: "STAFF_DEVICE_REMOVED",
      };
    }
    return s;
  });

  return { removedDevice, revokedSessions };
}

export function resetAllRegisteredStudentDevicesInDb(
  db: StudySpaceDatabase,
  params: { studentId: string; tenantId: string; revokedBy: string; reason?: string }
): { removedDevices: number; revokedSessions: number } {
  const before = (db.studentDevices || []).length;
  db.studentDevices = (db.studentDevices || []).filter(
    (d) => !(d.studentId === params.studentId && d.tenantId === params.tenantId)
  );
  const removedDevices = before - (db.studentDevices || []).length;
  const revokedSessions = revokeAllStudentSessionsInDb(db, params.studentId, {
    revokedBy: params.revokedBy,
    reason: params.reason || "STAFF_DEVICES_RESET",
  });
  return { removedDevices, revokedSessions };
}

export function revokeSingleStudentSessionInDb(
  db: StudySpaceDatabase,
  sessionId: string,
  studentId: string,
  revokedBy: string
): boolean {
  let found = false;
  const nowIso = new Date().toISOString();
  db.studentSessions = (db.studentSessions || []).map((s) => {
    if (s.id === sessionId && s.studentId === studentId && !s.revokedAt) {
      found = true;
      return { ...s, revokedAt: nowIso, revokedBy, revokeReason: "USER_SIGNOUT_DEVICE" };
    }
    return s;
  });
  return found;
}

export function parseCookieFromRequest(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  if (!match) return null;
  try {
    return decodeURIComponent(match.slice(name.length + 1));
  } catch {
    return null;
  }
}

export function getStudentSession(request: Request): StudentSessionPayload | null {
  const raw = parseCookieFromRequest(request, STUDENT_SESSION_COOKIE_NAME);
  if (!raw) return null;
  const parsed = verifyWithSecrets<StudentSessionPayload>(raw, getStudentSessionSecrets());
  if (!parsed || !parsed.studentId || !parsed.tenantId) return null;
  if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
  return parsed;
}

export interface ValidatedStudentSessionResult {
  valid: boolean;
  reason?: "UNAUTHENTICATED" | "REVOKED" | "EXPIRED" | "BLOCKED" | "APP_DISABLED" | "NOT_FOUND";
  statusCode: number;
  error?: string;
  cookiePayload?: StudentSessionPayload;
  dbSession?: StudentSession;
  student?: Student;
  isGuardian?: boolean;
  guardianLink?: GuardianLink;
  shouldPersistTouch?: boolean;
}

/**
 * Authoritative DB-backed student/guardian session check.
 * Enforces revocation on block/phone-change/signout-all and library app enablement.
 */
export function validateStudentSessionInDb(
  request: Request,
  db: StudySpaceDatabase,
  options?: { allowWhenAppDisabled?: boolean; touchIntervalMs?: number }
): ValidatedStudentSessionResult {
  const cookiePayload = getStudentSession(request);
  if (!cookiePayload) {
    return {
      valid: false,
      reason: "UNAUTHENTICATED",
      statusCode: 401,
      error: "Sign in to continue.",
    };
  }

  const student = db.students.find(
    (s) => s.id === cookiePayload.studentId && (s.tenantId || "tenant-apex") === cookiePayload.tenantId
  );
  if (!student) {
    return {
      valid: false,
      reason: "NOT_FOUND",
      statusCode: 401,
      error: "Student account not found.",
    };
  }

  if (student.status === "BLOCKED" || student.studentAppBlocked) {
    return {
      valid: false,
      reason: "BLOCKED",
      statusCode: 403,
      error: "Access paused. Contact the library desk for help.",
      student,
    };
  }

  let dbSession: StudentSession | undefined;
  let shouldPersistTouch = false;
  if (cookiePayload.sessionId) {
    const idx = (db.studentSessions || []).findIndex((s) => s.id === cookiePayload.sessionId);
    if (idx === -1) {
      return {
        valid: false,
        reason: "REVOKED",
        statusCode: 401,
        error: "Session ended. Please sign in again.",
      };
    }
    dbSession = db.studentSessions![idx];
    if (dbSession.revokedAt) {
      return {
        valid: false,
        reason: "REVOKED",
        statusCode: 401,
        error: "Session ended. Please sign in again.",
      };
    }
    const nowMs = Date.now();
    if (Date.parse(dbSession.expiresAt) <= nowMs) {
      return {
        valid: false,
        reason: "EXPIRED",
        statusCode: 401,
        error: "Session expired. Please sign in again.",
      };
    }
    const touchInterval = options?.touchIntervalMs ?? 5 * 60_000;
    if (nowMs - Date.parse(dbSession.lastSeenAt) > touchInterval) {
      const settings = getStudentAppSettings(db, cookiePayload.tenantId);
      const ttlSec = dbSession.sharedDevice
        ? STUDENT_SESSION_SHARED_SECONDS
        : Math.max(1, settings.sessionDaysRemembered) * 86400;
      dbSession = {
        ...dbSession,
        lastSeenAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + ttlSec * 1000).toISOString(),
      };
      db.studentSessions![idx] = dbSession;
      shouldPersistTouch = true;
    }
  }

  const settings = getStudentAppSettings(db, cookiePayload.tenantId);
  if (!settings.enabled && !options?.allowWhenAppDisabled) {
    return {
      valid: false,
      reason: "APP_DISABLED",
      statusCode: 403,
      error: settings.disabledMessage || "Student App is currently turned off by your library.",
      student,
      dbSession,
      cookiePayload,
    };
  }

  const isGuardian = cookiePayload.role === "GUARDIAN";
  const guardianLink =
    isGuardian && cookiePayload.guardianLinkId
      ? (db.guardianLinks || []).find(
          (g) => g.id === cookiePayload.guardianLinkId && g.studentId === student.id
        )
      : undefined;

  if (isGuardian && !guardianLink) {
    return {
      valid: false,
      reason: "REVOKED",
      statusCode: 403,
      error: "Guardian access was removed or minor reached 18.",
    };
  }

  return {
    valid: true,
    statusCode: 200,
    cookiePayload,
    dbSession,
    student,
    isGuardian,
    guardianLink,
    shouldPersistTouch,
  };
}

/**
 * Verifies the signed student session cookie BEFORE calling `getDatabase()` so Next.js
 * `cacheComponents` sees dynamic request header access during build prerendering and
 * unauthenticated callers fail closed without database I/O.
 */
export async function authenticateStudentRequest(
  request: Request,
  options?: { allowWhenAppDisabled?: boolean; touchIntervalMs?: number; includeReason?: boolean }
): Promise<
  | {
      authorized: true;
      db: StudySpaceDatabase;
      auth: ValidatedStudentSessionResult & {
        cookiePayload: StudentSessionPayload;
        student: Student;
      };
    }
  | { authorized: false; response: NextResponse }
> {
  const cookiePayload = getStudentSession(request);
  if (!cookiePayload) {
    return {
      authorized: false,
      response: NextResponse.json(
        {
          success: false,
          ...(options?.includeReason ? { reason: "UNAUTHENTICATED" as const } : {}),
          error: "Sign in to continue.",
        },
        { status: 401 }
      ),
    };
  }

  const db = await getDatabase();
  const auth = validateStudentSessionInDb(request, db, options);
  if (!auth.valid || !auth.cookiePayload || !auth.student) {
    return {
      authorized: false,
      response: NextResponse.json(
        {
          success: false,
          ...(options?.includeReason && auth.reason ? { reason: auth.reason } : {}),
          error: auth.error || "Unauthorized",
        },
        { status: auth.statusCode }
      ),
    };
  }

  return {
    authorized: true,
    db,
    auth: auth as ValidatedStudentSessionResult & {
      cookiePayload: StudentSessionPayload;
      student: Student;
    },
  };
}

export function requiresFreshOtpStepUp(
  session: StudentSession | undefined,
  maxAgeSeconds = 600
): boolean {
  if (!session?.lastOtpAt) return false;
  const elapsedMs = Date.now() - Date.parse(session.lastOtpAt);
  return elapsedMs > maxAgeSeconds * 1000;
}

export function validateStudentPasswordStrength(password: string): {
  ok: boolean;
  error?: string;
} {
  const pwd = password.trim();
  if (pwd.length < 6) {
    return { ok: false, error: "Password must be at least 6 characters long." };
  }
  if (pwd.length > 128) {
    return { ok: false, error: "Password cannot exceed 128 characters." };
  }
  return { ok: true };
}

export function hashStudentPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const dk = crypto.scryptSync(password.trim(), salt, 32).toString("hex");
  return `${salt}:${dk}`;
}

export function verifyStudentPassword(
  password: string,
  storedHash: string | undefined
): boolean {
  if (!storedHash || !password) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  if (!salt || !hex) return false;
  try {
    const computed = crypto.scryptSync(password.trim(), salt, 32);
    const expected = Buffer.from(hex, "hex");
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  } catch {
    return false;
  }
}

export function hashActivationToken(rawToken: string): string {
  const secrets = getStudentOtpSecrets();
  return crypto.createHmac("sha256", secrets.current).update(`act:${rawToken.trim()}`).digest("hex");
}

export function createActivationLinkInDb(
  db: StudySpaceDatabase,
  params: {
    studentId: string;
    tenantId: string;
    createdBy: string;
    kind?: "STAFF_INVITE" | "JOIN_HANDOFF";
    ttlHours?: number;
  }
): { rawToken: string; record: ActivationLink } {
  const nowMs = Date.now();
  const rawToken = crypto.randomBytes(24).toString("base64url");
  const ttlMs = (params.ttlHours ?? ACTIVATION_LINK_TTL_DAYS * 24) * 3600_000;
  const record: ActivationLink = {
    id: `act-${nowMs}-${crypto.randomUUID().slice(0, 6)}`,
    studentId: params.studentId,
    tenantId: params.tenantId,
    kind: params.kind ?? "STAFF_INVITE",
    tokenHash: hashActivationToken(rawToken),
    expiresAt: new Date(nowMs + ttlMs).toISOString(),
    createdBy: params.createdBy,
    createdAt: new Date(nowMs).toISOString(),
  };
  db.activationLinks = [record, ...(db.activationLinks || [])].slice(0, 400);
  return { rawToken, record };
}

export function attachStudentSessionCookie(
  response: NextResponse,
  token: string,
  maxAgeSeconds = STUDENT_SESSION_DEFAULT_DAYS * 86400
): void {
  response.cookies.set(STUDENT_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export function attachStudentDeviceCookie(response: NextResponse, deviceId: string): void {
  response.cookies.set(STUDENT_DEVICE_COOKIE_NAME, deviceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export function clearStudentSessionCookie(response: NextResponse): void {
  response.cookies.set(STUDENT_SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
