import crypto from "crypto";
import { NextResponse } from "next/server";

export const STUDENT_SESSION_COOKIE_NAME = "studyspace_student_session";
export const STUDENT_OTP_COOKIE_NAME = "studyspace_student_otp";
const STUDENT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const STUDENT_OTP_TTL_SECONDS = 60 * 5; // 5 minutes

export interface StudentSessionPayload {
  studentId: string;
  tenantId: string;
  phone: string;
  iat: number;
  exp: number;
}

interface StudentOtpChallenge {
  phone: string;
  tenantId: string;
  codeHash: string;
  exp: number;
}

function getStudentAuthSecret(): string {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.AUTH_SESSION_SECRET ||
    process.env.QR_TOKEN_SECRET;
  if (secret && secret.trim()) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be configured in production.");
  }
  return "studyspace-dev-student-secret-change-in-production";
}

function signPayload(data: unknown): string {
  const encoded = Buffer.from(JSON.stringify(data), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getStudentAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySignedToken<T>(token: string): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getStudentAuthSecret())
    .update(encoded)
    .digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function hashOtpCode(phone: string, code: string): string {
  return crypto
    .createHmac("sha256", getStudentAuthSecret())
    .update(`${phone}:${code.trim()}`)
    .digest("hex");
}

export function createOtpChallengeToken(phone: string, tenantId: string, code: string): string {
  const challenge: StudentOtpChallenge = {
    phone,
    tenantId,
    codeHash: hashOtpCode(phone, code),
    exp: Math.floor(Date.now() / 1000) + STUDENT_OTP_TTL_SECONDS,
  };
  return signPayload(challenge);
}

export function verifyOtpChallengeToken(
  token: string,
  phone: string,
  code: string
): { valid: boolean; tenantId?: string } {
  const parsed = verifySignedToken<StudentOtpChallenge>(token);
  if (!parsed || parsed.phone !== phone) return { valid: false };
  if (parsed.exp < Math.floor(Date.now() / 1000)) return { valid: false };
  const candidateHash = hashOtpCode(phone, code);
  const a = Buffer.from(candidateHash, "hex");
  const b = Buffer.from(parsed.codeHash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false };
  }
  return { valid: true, tenantId: parsed.tenantId };
}

export function createStudentSessionToken(payload: {
  studentId: string;
  tenantId: string;
  phone: string;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const full: StudentSessionPayload = {
    ...payload,
    iat: now,
    exp: now + STUDENT_SESSION_TTL_SECONDS,
  };
  return signPayload(full);
}

export function parseCookieFromRequest(request: Request, name: string): string | null {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  if (!match) return null;
  return decodeURIComponent(match.slice(name.length + 1));
}

export function getStudentSession(request: Request): StudentSessionPayload | null {
  const raw = parseCookieFromRequest(request, STUDENT_SESSION_COOKIE_NAME);
  if (!raw) return null;
  const parsed = verifySignedToken<StudentSessionPayload>(raw);
  if (!parsed || !parsed.studentId || !parsed.tenantId) return null;
  if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
  return parsed;
}

export function attachStudentSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(STUDENT_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: STUDENT_SESSION_TTL_SECONDS,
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
