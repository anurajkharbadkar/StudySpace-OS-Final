import { describe, it, expect, beforeEach, vi } from "vitest";
import { POST as signupTrialPost } from "@/app/api/auth/signup-trial/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { hashPassword } from "@/lib/auth/session";
import type { User } from "@/types";

const mockDb = {
  tenants: [] as unknown[],
  branches: [] as unknown[],
  users: [
    {
      id: "usr-phone-test",
      email: "owner@phonetest.in",
      phone: "9876501234",
      fullName: "Phone Owner",
      role: "LIBRARY_OWNER",
      tenantId: "tenant-apex",
      defaultBranchId: "branch-apex-main",
      branchAccessMode: "MULTI_BRANCH",
      passwordHash: hashPassword("studyspace123"),
      tokenVersion: 0,
      status: "ACTIVE",
    },
  ] as User[],
  seats: [] as unknown[],
  shifts: [] as unknown[],
  plans: [] as unknown[],
  students: [] as unknown[],
  memberships: [] as unknown[],
  payments: [] as unknown[],
  expenses: [] as unknown[],
  attendanceLogs: [] as unknown[],
  lockers: [] as unknown[],
  waitlist: [] as unknown[],
  dailyClosings: [] as unknown[],
  auditLogs: [] as unknown[],
  leadRequests: [] as unknown[],
};

vi.mock("@/lib/db", () => ({
  getDatabase: vi.fn(async () => mockDb),
  saveDatabase: vi.fn(async (next: typeof mockDb) => {
    Object.assign(mockDb, next);
  }),
}));

describe("Mobile Number Signup & Login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows an existing user to log in using their registered mobile number", async () => {
    const req = new Request("http://localhost:3002/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.51",
      },
      body: JSON.stringify({
        email: "9876501234",
        password: "studyspace123",
      }),
    });

    const res = await loginPost(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { success?: boolean; user?: { id: string } };
    expect(data.success).toBe(true);
    expect(data.user?.id).toBe("usr-phone-test");
  });

  it("allows instant trial signup with mobile number only and subsequent login with that mobile number", async () => {
    const signupReq = new Request("http://localhost:3002/api/auth/signup-trial", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.52",
      },
      body: JSON.stringify({
        fullName: "Kiran Patil",
        libraryName: "Patil Study Hub",
        city: "Nashik",
        email: "",
        phone: "9811223344",
        password: "password123",
        seatCount: "51-150",
        planInterest: "DEMO",
      }),
    });

    const signupRes = await signupTrialPost(signupReq);
    expect(signupRes.status).toBe(201);

    const loginReq = new Request("http://localhost:3002/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.53",
      },
      body: JSON.stringify({
        email: "9811223344",
        password: "password123",
      }),
    });

    const loginRes = await loginPost(loginReq);
    expect(loginRes.status).toBe(200);
    const data = (await loginRes.json()) as { success?: boolean };
    expect(data.success).toBe(true);
  });
});
