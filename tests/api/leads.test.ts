import { describe, it, expect, beforeEach } from "vitest";
import { POST as leadsPostHandler } from "@/app/api/leads/route";
import { clearRateLimit } from "@/lib/domain/rate-limit";

describe("POST /api/leads", () => {
  beforeEach(() => {
    clearRateLimit();
  });

  it("validates required fields and normalizes phone numbers", async () => {
    const badRes = await leadsPostHandler(
      new Request("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.1" },
        body: JSON.stringify({
          fullName: "A",
          libraryName: "Sankalp",
          city: "Pune",
          phone: "123",
        }),
      })
    );
    expect(badRes.status).toBe(400);

    const okRes = await leadsPostHandler(
      new Request("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.0.0.2" },
        body: JSON.stringify({
          fullName: "Rajesh Deshmukh",
          libraryName: "Sankalp Reading Hall",
          city: "Pune",
          phone: "+91 98765-43210",
          seatCount: "51-150",
          planInterest: "GROWTH_999",
        }),
      })
    );
    expect(okRes.status).toBe(201);
    const json = (await okRes.json()) as { success: boolean; leadId: string };
    expect(json.success).toBe(true);
    expect(json.leadId).toMatch(/^LD-/);
  });

  it("rate limits excessive lead submissions from the same IP", async () => {
    for (let i = 0; i < 8; i++) {
      const res = await leadsPostHandler(
        new Request("http://localhost/api/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.50" },
          body: JSON.stringify({
            fullName: "Anuraj",
            libraryName: "Apex Library",
            city: "Delhi",
            phone: "9876543210",
            seatCount: "51-150",
            planInterest: "STARTER_499",
          }),
        })
      );
      expect(res.status).toBe(201);
    }

    const blockedRes = await leadsPostHandler(
      new Request("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.50" },
        body: JSON.stringify({
          fullName: "Anuraj",
          libraryName: "Apex Library",
          city: "Delhi",
          phone: "9876543210",
        }),
      })
    );
    expect(blockedRes.status).toBe(429);
  });
});
