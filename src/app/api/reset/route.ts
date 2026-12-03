import { NextResponse } from "next/server";
import { resetDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";

export async function POST(request?: Request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { success: false, error: "Forbidden in production environment." },
      { status: 403 }
    );
  }

  const auth = await authorizeRequest(request, "TENANT_MANAGE");
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status }
    );
  }

  try {
    const pristine = await resetDatabase();
    return NextResponse.json({
      success: true,
      message: "Database reset to initial seed state",
      data: pristine,
      ...pristine,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
