import { describe, it, expect } from "vitest";
import {
  QR_WINDOW_SECONDS,
  generateQrToken,
  verifyQrToken,
  computeQrWindowIndex,
} from "@/lib/domain/qr-token";
import { renderQrSvg } from "@/lib/domain/qr-svg";

describe("Dynamic Rotating QR Token & SVG Engine", () => {
  const SECRET = "test-unit-qr-secret-2026";

  it("generates token in `${tenantId}:${windowIndex}:${64Hex}` format with accurate countdown", () => {
    const windowBaseMs = 1_760_000_000_000;
    const alignedStartMs =
      Math.floor(windowBaseMs / (QR_WINDOW_SECONDS * 1000)) * (QR_WINDOW_SECONDS * 1000);

    const atStart = generateQrToken("tenant-apex", alignedStartMs, SECRET);
    expect(atStart.windowSeconds).toBe(15);
    expect(atStart.expiresInSeconds).toBe(15);
    expect(atStart.tenantId).toBe("tenant-apex");
    const parts = atStart.token.split(":");
    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe("tenant-apex");
    expect(parts[1]).toBe(String(atStart.windowIndex));
    expect(parts[2]).toMatch(/^[0-9a-f]{64}$/);

    const atEnd = generateQrToken("tenant-apex", alignedStartMs + 14_000, SECRET);
    expect(atEnd.windowIndex).toBe(atStart.windowIndex);
    expect(atEnd.expiresInSeconds).toBe(1);
  });

  it("accepts current window W and previous window W-1, and rejects W-2 (EXPIRED) and W+1 (FUTURE_WINDOW)", () => {
    const windowW = 117_000_000;
    const issuedAtMs = windowW * 15_000 + 2_000;
    const { token } = generateQrToken("tenant-apex", issuedAtMs, SECRET);

    // Same window W
    expect(
      verifyQrToken(token, "tenant-apex", windowW * 15_000 + 10_000, SECRET)
    ).toEqual({
      valid: true,
      windowUsed: windowW,
      tenantId: "tenant-apex",
    });

    // Previous window tolerance (checked at W + 1)
    expect(
      verifyQrToken(token, "tenant-apex", (windowW + 1) * 15_000 + 14_000, SECRET)
    ).toEqual({
      valid: true,
      windowUsed: windowW,
      tenantId: "tenant-apex",
    });

    // Expired (checked at W + 2)
    expect(
      verifyQrToken(token, "tenant-apex", (windowW + 2) * 15_000, SECRET)
    ).toEqual({
      valid: false,
      reason: "EXPIRED",
    });

    // Future window (checked at W - 1)
    expect(
      verifyQrToken(token, "tenant-apex", (windowW - 1) * 15_000 + 10_000, SECRET)
    ).toEqual({
      valid: false,
      reason: "FUTURE_WINDOW",
    });
  });

  it("rejects TENANT_MISMATCH, INVALID_SIGNATURE, and MALFORMED tokens deterministically", () => {
    const nowMs = 1_760_000_010_000;
    const { token } = generateQrToken("tenant-apex", nowMs, SECRET);

    // Cross-tenant attempt
    expect(verifyQrToken(token, "tenant-zenith", nowMs, SECRET)).toEqual({
      valid: false,
      reason: "TENANT_MISMATCH",
    });

    // Tampered signature byte
    const lastChar = token.slice(-1);
    const flipped = lastChar === "a" ? "b" : "a";
    const tamperedSig = token.slice(0, -1) + flipped;
    expect(verifyQrToken(tamperedSig, "tenant-apex", nowMs, SECRET)).toEqual({
      valid: false,
      reason: "INVALID_SIGNATURE",
    });

    // Tampered window index with original signature
    const [tId, win, sig] = token.split(":");
    const tamperedWindow = `${tId}:${Number(win) + 1}:${sig}`;
    expect(verifyQrToken(tamperedWindow, "tenant-apex", nowMs, SECRET)).toEqual({
      valid: false,
      reason: "INVALID_SIGNATURE",
    });

    // Wrong secret
    expect(verifyQrToken(token, "tenant-apex", nowMs, "wrong-secret")).toEqual({
      valid: false,
      reason: "INVALID_SIGNATURE",
    });

    // Malformed payloads
    for (const bad of [
      "",
      "abc",
      "tenant-apex:123",
      "tenant-apex:123:abc:extra",
      `tenant-apex:notnum:${"a".repeat(64)}`,
      "tenant-apex:100:shorthex",
    ]) {
      expect(verifyQrToken(bad, "tenant-apex", nowMs, SECRET)).toEqual({
        valid: false,
        reason: "MALFORMED",
      });
    }
  });

  it("computes window index consistently and renders valid SVG via qr-svg.ts", async () => {
    const nowMs = 1_760_000_010_000;
    expect(computeQrWindowIndex(nowMs)).toBe(Math.floor(Math.floor(nowMs / 1000) / 15));

    const { token } = generateQrToken("tenant-apex", nowMs, SECRET);
    const svg = await renderQrSvg(token);
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
    await expect(renderQrSvg("")).rejects.toThrow();
  });
});
