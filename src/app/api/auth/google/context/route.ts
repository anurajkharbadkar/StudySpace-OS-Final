import { NextResponse } from "next/server";
import {
  GOOGLE_SIGNUP_CONTEXT_COOKIE,
  GOOGLE_TENANT_CHOICE_COOKIE,
  readGoogleSignupContextFromRequest,
  readGoogleTenantChoiceFromRequest,
} from "@/lib/auth/google-oauth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");

  if (kind === "tenants") {
    const choice = readGoogleTenantChoiceFromRequest(request);
    if (!choice) {
      return NextResponse.json(
        { active: false, error: "Google sign-in selection expired." },
        { status: 404 }
      );
    }
    return NextResponse.json({
      active: true,
      email: choice.email,
      name: choice.name,
      tenants: choice.tenants,
    });
  }

  const signup = readGoogleSignupContextFromRequest(request);
  if (!signup) {
    return NextResponse.json(
      { active: false, error: "No active Google signup context." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    active: true,
    email: signup.email,
    name: signup.name,
    picture: signup.picture ?? null,
  });
}

export async function DELETE() {
  const response = NextResponse.json({ cleared: true });
  response.cookies.set(GOOGLE_SIGNUP_CONTEXT_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(GOOGLE_TENANT_CHOICE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/google",
    maxAge: 0,
  });
  return response;
}
