import { NextResponse } from "next/server";
import { getDatabase, saveDatabase } from "@/lib/db";
import { withRouteMutex } from "@/lib/domain/route-mutex";
import {
  clearStudentSessionCookie,
  getStudentSession,
  revokeSingleStudentSessionInDb,
} from "@/lib/student-auth";

export async function POST(request: Request) {
  const session = getStudentSession(request);
  if (session?.sessionId) {
    await withRouteMutex(async () => {
      const db = await getDatabase();
      if (revokeSingleStudentSessionInDb(db, session.sessionId!, session.studentId, session.studentId)) {
        await saveDatabase(db);
      }
    });
  }
  const res = NextResponse.json({ success: true });
  clearStudentSessionCookie(res);
  return res;
}
