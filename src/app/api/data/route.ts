import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";

export async function GET() {
  try {
    const db = await getDatabase();
    return NextResponse.json({
      success: true,
      data: db,
      ...db,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const payload = body.data || body;
    await saveDatabase(payload);
    const updated = await getDatabase();
    return NextResponse.json({
      success: true,
      data: updated,
      ...updated,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    );
  }
}
