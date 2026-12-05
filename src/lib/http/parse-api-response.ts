export interface SafeApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage: string | null;
}

/**
 * Fetches an API endpoint and classifies HTTP, non-JSON, timeout, and genuine
 * connectivity failures distinctly so the UI never displays a misleading
 * "Network error" message when the server returned a 5xx or 504 response.
 */
export async function safeFetchJson<T = Record<string, unknown>>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<SafeApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      status: 0,
      data: null,
      errorMessage: isAbort
        ? "The request timed out before the server responded. Please try again."
        : "Unable to reach the server. Please verify your internet connection or try refreshing.",
    };
  }

  let parsed: (T & { error?: string; message?: string }) | null = null;
  try {
    const rawText = await response.text();
    if (rawText.trim()) {
      parsed = JSON.parse(rawText) as T & { error?: string; message?: string };
    }
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const structuredError =
      parsed && typeof parsed.error === "string" && parsed.error.trim()
        ? parsed.error.trim()
        : parsed && typeof parsed.message === "string" && parsed.message.trim()
          ? parsed.message.trim()
          : null;

    if (structuredError) {
      return {
        ok: false,
        status: response.status,
        data: parsed,
        errorMessage: structuredError,
      };
    }

    if (response.status === 502 || response.status === 503 || response.status === 504) {
      return {
        ok: false,
        status: response.status,
        data: null,
        errorMessage: `The server took too long or is temporarily unavailable (HTTP ${response.status}). Please retry in a moment.`,
      };
    }

    return {
      ok: false,
      status: response.status,
      data: null,
      errorMessage: `Server error (HTTP ${response.status}) while processing your request. Please try again.`,
    };
  }

  if (!parsed) {
    return {
      ok: false,
      status: response.status,
      data: null,
      errorMessage: `Unexpected non-JSON response from server (HTTP ${response.status}). Please refresh and try again.`,
    };
  }

  return {
    ok: true,
    status: response.status,
    data: parsed,
    errorMessage: null,
  };
}
