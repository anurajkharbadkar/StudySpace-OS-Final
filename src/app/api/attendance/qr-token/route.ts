import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { requireModuleEnabled } from "@/lib/domain/module-guard";
import {
  generateDailyBranchQrToken,
  generateQrToken,
  generateReceptionCheckInCode,
  generateStaticBranchQrToken,
} from "@/lib/domain/qr-token";
import { getTodayIstDateString } from "@/lib/domain/formatters";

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
    const db = await getDatabase();
    const modBlocked = requireModuleEnabled(db, context.tenantId, "attendance");
    if (modBlocked) return modBlocked;

    const reqUrl = request ? new URL(request.url) : null;
    const posterMode = reqUrl ? reqUrl.searchParams.get("poster") : null;
    const requestedBranchId = reqUrl?.searchParams.get("branchId")?.trim() || "";
    const tenantBranches = (db.branches || []).filter(
      (b) => b.tenantId === context.tenantId && b.isActive !== false
    );
    const branchLocked = context.branchAccessMode === "LOCKED";
    const resolvedBranch =
      (!branchLocked && requestedBranchId
        ? tenantBranches.find((b) => b.id === requestedBranchId)
        : undefined) ||
      (context.defaultBranchId
        ? tenantBranches.find((b) => b.id === context.defaultBranchId)
        : undefined) ||
      tenantBranches.find((b) => b.isDefault) ||
      tenantBranches[0];
    const branchId = resolvedBranch?.id || context.defaultBranchId || "DEFAULT";

    if (posterMode === "daily" || posterMode === "static") {
      const posterToken =
        posterMode === "daily"
          ? generateDailyBranchQrToken(context.tenantId, branchId, getTodayIstDateString())
          : generateStaticBranchQrToken(context.tenantId, branchId);
      return NextResponse.json(
        {
          success: true,
          posterMode,
          posterToken,
          tenantId: context.tenantId,
          branchId,
          generatedAt: new Date().toISOString(),
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const issued = generateQrToken(
      context.tenantId,
      Date.now(),
      undefined,
      branchId !== "DEFAULT" ? branchId : undefined
    );
    const checkInCode = generateReceptionCheckInCode(
      context.tenantId,
      branchId
    );

    return NextResponse.json(
      {
        success: true,
        token: issued.token,
        tenantId: issued.tenantId,
        windowIndex: issued.windowIndex,
        expiresInSeconds: issued.expiresInSeconds,
        windowSeconds: issued.windowSeconds,
        checkInCode: checkInCode.code,
        checkInCodeExpiresInSeconds: checkInCode.expiresInSeconds,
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
