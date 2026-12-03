import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { generateQrToken } from "@/lib/domain/qr-token";

export async function GET(request?: Request) {
  try {
    const auth = await authorizeRequest(request, "ATTENDANCE_PUNCH");
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error },
        { status: auth.status }
      );
    }
    const context = auth.context;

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
