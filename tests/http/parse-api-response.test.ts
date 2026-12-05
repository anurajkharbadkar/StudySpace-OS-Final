import { afterEach, describe, expect, it, vi } from "vitest";
import { safeFetchJson } from "@/lib/http/parse-api-response";

describe("safeFetchJson response & error classification", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("classifies HTTP 500 plain-text/HTML server error accurately instead of Network error", async () => {
    global.fetch = vi.fn(async () => {
      return new Response("Internal Server Error", {
        status: 500,
        headers: { "Content-Type": "text/plain" },
      });
    });

    const result = await safeFetchJson("/api/auth/signup-trial", { method: "POST" });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(500);
    expect(result.errorMessage).toContain("HTTP 500");
    expect(result.errorMessage?.toLowerCase()).not.toContain("network error");
  });

  it("classifies HTTP 504 gateway timeout cleanly", async () => {
    global.fetch = vi.fn(async () => {
      return new Response("FUNCTION_INVOCATION_TIMEOUT", { status: 504 });
    });

    const result = await safeFetchJson("/api/auth/signup-trial", { method: "POST" });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(504);
    expect(result.errorMessage).toContain("HTTP 504");
  });

  it("returns structured JSON error messages from API routes", async () => {
    global.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({ error: "Database schema update in progress." }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    });

    const result = await safeFetchJson("/api/auth/signup-trial", { method: "POST" });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(503);
    expect(result.errorMessage).toBe("Database schema update in progress.");
  });

  it("reports connection error when fetch throws TypeError", async () => {
    global.fetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });

    const result = await safeFetchJson("/api/auth/signup-trial", { method: "POST" });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(0);
    expect(result.errorMessage).toContain("Unable to reach the server");
  });
});
