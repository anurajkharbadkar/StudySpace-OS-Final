import { NextResponse } from "next/server";
import { authorizeRequest } from "@/lib/auth";

export interface GeoSearchCandidate {
  displayName: string;
  lat: number;
  lng: number;
}

export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") || "").trim();
  if (query.length < 2) {
    return NextResponse.json({ success: true, results: [] as GeoSearchCandidate[] });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${encodeURIComponent(
      query
    )}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "StudySpaceOS/1.0 (branch-location-picker)",
      },
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: "Location search temporarily unavailable." },
        { status: 502 }
      );
    }

    const raw = (await res.json()) as Array<{
      display_name?: string;
      lat?: string;
      lon?: string;
    }>;

    const results: GeoSearchCandidate[] = (Array.isArray(raw) ? raw : [])
      .map((item) => ({
        displayName: String(item.display_name || "").trim(),
        lat: Number(item.lat),
        lng: Number(item.lon),
      }))
      .filter(
        (item) =>
          item.displayName.length > 0 &&
          Number.isFinite(item.lat) &&
          Number.isFinite(item.lng)
      );

    return NextResponse.json({ success: true, results });
  } catch {
    return NextResponse.json(
      { success: false, error: "Could not reach location search service." },
      { status: 504 }
    );
  }
}
