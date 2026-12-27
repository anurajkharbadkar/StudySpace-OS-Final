import { NextResponse } from "next/server";
import { getSecurityContext, invalidateActiveSessionCache } from "@/lib/auth";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";

export async function POST(request?: Request) {
  const sec = getSecurityContext(request);
  if (sec.isAuthorized && sec.tenantId && sec.userId) {
    invalidateActiveSessionCache(sec.tenantId, sec.userId);
  }
  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
