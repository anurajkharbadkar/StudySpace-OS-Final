import { NextResponse } from "next/server";
import { clearStudentSessionCookie } from "@/lib/student-auth";

export async function POST() {
  const res = NextResponse.json({ success: true });
  clearStudentSessionCookie(res);
  return res;
}
