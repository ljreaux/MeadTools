/** How long a request may take before it counts as a lost connection. */
const BASE_TIMEOUT_MS = 30_000;
/** Extra time for large bodies such as photos, allowing about 10 KB a second. */
const UPLOAD_BYTES_PER_MS = 10;

export function requestTimeoutMs(body: string | undefined) {
  return BASE_TIMEOUT_MS + Math.ceil((body?.length ?? 0) / UPLOAD_BYTES_PER_MS);
}

/**
 * Runs `request` and rejects once `timeoutMs` has passed, aborting it through
 * the signal. The system's own fetch waits forever on a connection that stays
 * open without answering, which left screens loading and entries unsent.
 */
export async function withTimeout<T>(
  request: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("The request timed out"));
      controller.abort();
    }, timeoutMs);
  });
  try {
    return await Promise.race([request(controller.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}
