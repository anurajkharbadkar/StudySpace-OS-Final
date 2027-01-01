export interface FetchWithTimeoutOptions {
  timeoutMs?: number;
  /** Number of retries (in addition to initial attempt). Default 0 (no retry). */
  maxRetries?: number;
  baseRetryDelayMs?: number;
  /** HTTP methods eligible for automatic transient retry. Defaults to safe methods only. */
  retryMethods?: ReadonlyArray<string>;
}

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_RETRY_METHODS = new Set(["GET", "HEAD"]);
const TRANSIENT_HTTP_STATUSES = new Set([408, 429, 502, 503, 504]);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Executes `fetch` with a bounded timeout (`AbortController`) and optional
 * exponential-backoff retries strictly restricted to safe/idempotent methods.
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: FetchWithTimeoutOptions = {}
): Promise<Response> {
  const timeoutMs = Math.max(200, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const method = (init.method || "GET").toUpperCase();
  const retryableMethod = options.retryMethods
    ? new Set(options.retryMethods.map((m) => m.toUpperCase())).has(method)
    : DEFAULT_RETRY_METHODS.has(method);
  const maxRetries = retryableMethod ? Math.max(0, options.maxRetries ?? 0) : 0;
  const baseDelayMs = Math.max(50, options.baseRetryDelayMs ?? 200);

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const externalSignal = init.signal;
    let onExternalAbort: (() => void) | undefined;

    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        onExternalAbort = () => controller.abort();
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }

    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(input, {
        ...init,
        signal: controller.signal,
      });

      if (attempt < maxRetries && TRANSIENT_HTTP_STATUSES.has(response.status)) {
        await response.body?.cancel().catch(() => {});
        const backoff = baseDelayMs * 2 ** attempt;
        await delay(backoff);
        continue;
      }

      return response;
    } catch (err) {
      lastError = err;
      const isTimeoutOrNetwork =
        err instanceof Error &&
        (err.name === "AbortError" || err.name === "TypeError");

      if (attempt < maxRetries && isTimeoutOrNetwork && !externalSignal?.aborted) {
        const backoff = baseDelayMs * 2 ** attempt;
        await delay(backoff);
        continue;
      }

      if (err instanceof Error && err.name === "AbortError" && !externalSignal?.aborted) {
        throw new Error(`External request timed out after ${timeoutMs}ms.`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal && onExternalAbort) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("External request failed after retries.");
}
