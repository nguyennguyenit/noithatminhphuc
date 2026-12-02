// Plain-text responses for the machine-facing endpoints. Bodies are fixed codes, never echoes of
// the request; `no-store` keeps cron responses out of caches (Vercel does not log cached cron runs).
export function textResponse(status: number, body = ''): Response {
  return new Response(status === 204 ? null : body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/** Outcome of a job that can also run without HTTP (a scheduled handler): status code and fixed body. */
export interface TextResult {
  status: number;
  body: string;
}

export const resultResponse = ({ status, body }: TextResult): Response => textResponse(status, body);
