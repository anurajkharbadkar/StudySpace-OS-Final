import { NextResponse } from "next/server";
import { getSecurityContext } from "@/lib/auth";
import { generateQrToken } from "@/lib/domain/qr-token";

export async function GET(request?: Request) {
  try {
    const context = getSecurityContext(request);
    if (!context.isAuthorized) {
      return NextResponse.json(
        { success: false, error: context.authError || "Access Denied: Invalid user role." },
        { status: 403 }
      );
    }

    const issued = generateQrToken(context.tenantId);

    return NextResponse.json(
      {
        success: true,
        token: issued.token,
        tenantId: issued.tenantId,
        windowIndex: issued.windowIndex,
        expiresInSeconds: issued.expiresInSeconds,
        windowSeconds: issued.windowSeconds,
        generatedAt: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to generate QR token",
      },
      { status: 500 }
    );
  }
}
