// Deadline for an outgoing request (fetch + reading its body), Web-standard only.
// AbortSignal.timeout() is not used: Node 22 runs its timer unref'd, so a request waiting only on
// that signal does not keep the event loop alive (the process can exit before the abort fires).
// A plain setTimeout holds the loop, and is always cleared once the work settles.

/** Runs `work` with a signal aborted (reason: TimeoutError) after `timeoutMs`. */
export async function withTimeout<T>(timeoutMs: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('request timed out', 'TimeoutError')), timeoutMs);
  try {
    return await work(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/** True for the error a fetch or body read throws once its signal was aborted. */
export function isAbortError(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  return name === 'TimeoutError' || name === 'AbortError';
}
