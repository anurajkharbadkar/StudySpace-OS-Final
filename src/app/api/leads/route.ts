import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/domain/rate-limit";
import { getDatabase, saveDatabase } from "@/lib/db";
import { authorizeRequest } from "@/lib/auth";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import type { LeadRequest } from "@/types";

const VALID_SEAT_RANGES = new Set(["1-50", "51-150", "151-350", "350+"]);
const VALID_PLANS = new Set([
  "STARTER_499",
  "GROWTH_999",
  "SCALE_1999",
  "ENTERPRISE_CUSTOM",
  "DEMO",
]);

export interface LeadSubmissionPayload {
  fullName?: string;
  libraryName?: string;
  city?: string;
  phone?: string;
  seatCount?: string;
  planInterest?: string;
  notes?: string;
}

export async function POST(request: Request) {
  try {
    let body: LeadSubmissionPayload;
    try {
      body = (await request.json()) as LeadSubmissionPayload;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const libraryName = typeof body.libraryName === "string" ? body.libraryName.trim() : "";
    const city = typeof body.city === "string" ? body.city.trim() : "";
    const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
    const normalizedPhone = rawPhone.replace(/\D/g, "");
    const seatCount = typeof body.seatCount === "string" ? body.seatCount.trim() : "51-150";
    const planInterest =
      typeof body.planInterest === "string" ? body.planInterest.trim().toUpperCase() : "GROWTH_999";
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";

    if (fullName.length < 2 || fullName.length > 80) {
      return NextResponse.json(
        { error: "Please enter your full name (2 to 80 characters)." },
        { status: 400 }
      );
    }

    if (libraryName.length < 2 || libraryName.length > 100) {
      return NextResponse.json(
        { error: "Please enter your reading room or library name." },
        { status: 400 }
      );
    }

    if (city.length < 2 || city.length > 60) {
      return NextResponse.json({ error: "Please enter your city." }, { status: 400 });
    }

    if (normalizedPhone.length < 10 || normalizedPhone.length > 15) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit WhatsApp or mobile number." },
        { status: 400 }
      );
    }

    if (!VALID_SEAT_RANGES.has(seatCount)) {
      return NextResponse.json({ error: "Invalid seat capacity tier selected." }, { status: 400 });
    }

    if (!VALID_PLANS.has(planInterest)) {
      return NextResponse.json({ error: "Invalid plan selection." }, { status: 400 });
    }

    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "local";

    const rate = checkRateLimit(`lead:${clientIp}`, 8, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many requests received. Please try again in ${rate.retryAfterSeconds}s.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const leadId = `LD-${Date.now().toString(36).toUpperCase()}`;
    const maskedPhone = `${"*".repeat(Math.max(0, normalizedPhone.length - 4))}${normalizedPhone.slice(-4)}`;
    const createdAt = new Date().toISOString();

    const leadRecord: LeadRequest = {
      id: leadId,
      type: planInterest === "DEMO" ? "DEMO_REQUEST" : "CONTACT",
      status: "NEW",
      fullName,
      libraryName,
      city,
      phone: normalizedPhone,
      seatCount,
      planInterest,
      notes: notes || undefined,
      createdAt,
    };

    await withRouteMutex(async () => {
      const db = await getDatabase();
      db.leads = [leadRecord, ...(db.leads ?? [])].slice(0, 500);
      await saveDatabase(db);
    });

    console.info(
      "[STUDYSPACE_LEAD]",
      JSON.stringify({
        leadId,
        libraryName,
        city,
        seatCount,
        planInterest,
        phoneTail: maskedPhone,
        submittedAt: createdAt,
      })
    );

    if (process.env.NODE_ENV !== "production" && process.env.VERCEL !== "1") {
      try {
        const fs = await import("node:fs/promises");
        const path = await import("node:path");
        const leadsPath = path.join(process.cwd(), "data", "leads.jsonl");
        await fs.mkdir(path.dirname(leadsPath), { recursive: true });
        await fs.appendFile(
          leadsPath,
          JSON.stringify({
            leadId,
            fullName,
            libraryName,
            city,
            phone: normalizedPhone,
            seatCount,
            planInterest,
            notes,
            createdAt: new Date().toISOString(),
          }) + "\n",
          "utf8"
        );
      } catch (err) {
        console.warn("[STUDYSPACE_LEAD_LOCAL_PERSIST_SKIPPED]", err);
      }
    }

    return NextResponse.json(
      {
        success: true,
        leadId,
        message: "Thank you! Our onboarding specialist will reach out on WhatsApp within 2 hours.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[STUDYSPACE_LEAD_ERROR]", err);
    return NextResponse.json(
      { error: "Unable to submit request right now. Please try again." },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  const auth = await authorizeRequest(request, "TENANT_MANAGE");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = await getDatabase();
  return NextResponse.json({
    success: true,
    leads: db.leads ?? [],
  });
}

export async function PATCH(request: Request) {
  const auth = await authorizeRequest(request, "TENANT_MANAGE");
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    status?: LeadRequest["status"];
  } | null;

  const validStatuses = new Set(["NEW", "CONTACTED", "CONVERTED", "ARCHIVED"]);
  if (!body?.id || !body.status || !validStatuses.has(body.status)) {
    return NextResponse.json(
      { error: "Valid lead id and status are required." },
      { status: 400 }
    );
  }

  return withRouteMutex(async () => {
    const db = await getDatabase();
    const leads = db.leads ?? [];
    const idx = leads.findIndex((l) => l.id === body.id);
    if (idx === -1) {
      return NextResponse.json({ error: "Request not found." }, { status: 404 });
    }
    leads[idx] = { ...leads[idx], status: body.status! };
    db.leads = leads;
    await saveDatabase(db);
    return NextResponse.json({ success: true, lead: leads[idx] });
  });
}
