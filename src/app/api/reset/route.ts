import { NextResponse } from "next/server";
import { resetDatabase } from "@/lib/db";

export async function POST() {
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
