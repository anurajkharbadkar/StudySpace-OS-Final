import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { QrCheckInSheet } from "@/components/student/QrCheckInSheet";
import { STUDENT_PORTAL_COPY } from "@/lib/i18n/student-translations";

describe("QrCheckInSheet camera scanner", () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalBarcodeDetector = (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "isSecureContext", {
      value: true,
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: originalMediaDevices,
      configurable: true,
    });
    (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector =
      originalBarcodeDetector;
  });

  it("mounts <video>, attaches MediaStream via srcObject, plays, and submits detected QR code", async () => {
    const stopTrack = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: stopTrack }],
    } as unknown as MediaStream;

    const getUserMedia = vi.fn().mockResolvedValue(fakeStream);
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia },
      configurable: true,
    });

    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue(undefined);
    Object.defineProperty(HTMLMediaElement.prototype, "readyState", {
      value: 4,
      configurable: true,
    });

    const detectMock = vi.fn().mockResolvedValue([{ rawValue: "SSBR:live-token-123" }]);
    (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector = class {
      detect = detectMock;
    };

    const onSubmitScan = vi.fn().mockResolvedValue({ ok: true });
    const onClose = vi.fn();

    render(
      <QrCheckInSheet
        isOpen={true}
        onClose={onClose}
        isCheckedIn={false}
        qrCheckInMode="BOTH"
        secondCheckMode="NONE"
        copy={STUDENT_PORTAL_COPY.en}
        onSubmitScan={onSubmitScan}
        onJumpToPay={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Open Camera Scanner/i }));

    await waitFor(() => {
      const video = document.querySelector("video") as HTMLVideoElement | null;
      expect(video).not.toBeNull();
      expect(video?.srcObject).toBe(fakeStream);
    });

    expect(playSpy).toHaveBeenCalled();

    await waitFor(() => {
      expect(onSubmitScan).toHaveBeenCalledWith({ qrCode: "SSBR:live-token-123" });
    });

    expect(stopTrack).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    playSpy.mockRestore();
  });

  it("falls back to { video: true } if environment facingMode fails and stops tracks cleanly on Stop camera", async () => {
    const stopTrack = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: stopTrack }],
    } as unknown as MediaStream;

    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("Not found", "OverconstrainedError"))
      .mockResolvedValueOnce(fakeStream);

    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia },
      configurable: true,
    });
    (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector = undefined;

    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockResolvedValue(undefined);

    render(
      <QrCheckInSheet
        isOpen={true}
        onClose={vi.fn()}
        isCheckedIn={false}
        qrCheckInMode="BOTH"
        secondCheckMode="NONE"
        copy={STUDENT_PORTAL_COPY.en}
        onSubmitScan={vi.fn().mockResolvedValue({ ok: true })}
        onJumpToPay={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Open Camera Scanner/i }));

    await waitFor(() => {
      expect(getUserMedia).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("button", { name: /Stop camera/i })).toBeDefined();
      expect(screen.getByText(/if auto-scan isn't supported/i)).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: /Stop camera/i }));
    expect(stopTrack).toHaveBeenCalled();
    playSpy.mockRestore();
  });
});
