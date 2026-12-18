import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import { resolvePublicBranchShowcase } from "@/lib/domain/public-branch";
import { checkDistributedRateLimit } from "@/lib/domain/rate-limit";
import { extractClientIp, hashIpAddress } from "@/lib/student-auth";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const ipHash = hashIpAddress(extractClientIp(request));
  const rate = await checkDistributedRateLimit(`pub-branch:${ipHash}`, 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { success: false, error: "Too many requests. Please slow down." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const checkDate = searchParams.get("date")?.trim() || undefined;
  const holderRef = searchParams.get("holder")?.trim() || undefined;

  const db = await getDatabase();
  const res = resolvePublicBranchShowcase({
    db,
    slugOrCode: slug,
    checkDate,
    holderRef,
    includeAvailability: true,
    includeSeatMapForOtp: false,
  });

  if (!res.ok) {
    if (res.redirectToSlug) {
      return NextResponse.json(
        { success: false, redirectToSlug: res.redirectToSlug, error: res.error },
        {
          status: 308,
          headers: {
            Location: `/api/public/branches/${encodeURIComponent(res.redirectToSlug)}`,
          },
        }
      );
    }
    return NextResponse.json({ success: false, error: res.error }, { status: res.statusCode });
  }

  return NextResponse.json(
    {
      success: true,
      showcase: res.showcase,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=30",
      },
    }
  );
}
