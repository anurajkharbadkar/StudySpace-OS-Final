import QRCode from "qrcode";

export interface RenderQrSvgOptions {
  width?: number;
  margin?: number;
  errorCorrectionLevel?: "L" | "M" | "Q" | "H";
}

/**
 * Browser-safe SVG QR code renderer wrapping `qrcode`.
 * Contains zero Node-only built-in imports so Next.js client components can import it directly.
 */
export async function renderQrSvg(
  payload: string,
  options: RenderQrSvgOptions = {}
): Promise<string> {
  if (typeof payload !== "string" || payload.trim().length === 0) {
    throw new Error("QR payload must be a non-empty string.");
  }

  return QRCode.toString(payload, {
    type: "svg",
    width: options.width ?? 220,
    margin: options.margin ?? 1,
    errorCorrectionLevel: options.errorCorrectionLevel ?? "M",
  });
}
