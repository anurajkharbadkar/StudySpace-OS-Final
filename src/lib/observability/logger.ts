import crypto from "node:crypto";

export type LogLevel = "info" | "warn" | "error";

export interface StructuredLogContext {
  requestId?: string;
  route?: string;
  tenantId?: string;
  latencyMs?: number;
  [key: string]: unknown;
}

const SENSITIVE_KEY_PATTERN =
  /(password|pin|secret|token|authorization|cookie|aadhaar|kycdocnumber|keysecret|webhooksecret|phone|mobile|client_secret|apikey|api_key)/i;

/**
 * Extracts or generates a safe correlation ID (`x-request-id`) for a request.
 */
export function resolveRequestId(request?: Request | Headers | null): string {
  const headers =
    request instanceof Headers
      ? request
      : request && "headers" in request
        ? request.headers
        : null;
  const incoming = headers?.get("x-request-id")?.trim() || "";
  if (/^[a-zA-Z0-9._-]{8,64}$/.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

/**
 * Recursively strips PII, credentials, tokens, and secrets before structured log output.
 */
export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 5) return "[TRUNCATED]";
  if (typeof value === "string") {
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitiveData(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

function emitLog(level: LogLevel, event: string, context: StructuredLogContext = {}): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(redactSensitiveData(context) as Record<string, unknown>),
  };

  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function logInfo(event: string, context?: StructuredLogContext): void {
  emitLog("info", event, context);
}

export function logWarn(event: string, context?: StructuredLogContext): void {
  emitLog("warn", event, context);
}

export function logError(event: string, context?: StructuredLogContext): void {
  emitLog("error", event, context);
}
