// Catalog errors. Messages never contain a request URL: the POS API key travels in the
// query string, so a URL in a message, stack or `cause` would leak it into build logs.

export type PosFetchReason =
  | 'http-status'
  | 'redirect'
  | 'network'
  | 'timeout'
  | 'bad-response'
  | 'api-error'
  | 'key-rejected'
  | 'retry-after-too-long'
  | 'unstable-pagination';

/** POS could not be read reliably. `cause` is deliberately never set. */
export class PosFetchError extends Error {
  readonly reason: PosFetchReason;
  readonly page: number | null;
  readonly status: number | null;

  constructor(reason: PosFetchReason, detail: { page?: number | null; status?: number | null; note?: string } = {}) {
    const page = detail.page ?? null;
    const status = detail.status ?? null;
    const parts = [`POS fetch failed: ${reason}`];
    if (page !== null) parts.push(`page ${page}`);
    if (status !== null) parts.push(`status ${status}`);
    if (detail.note) parts.push(detail.note);
    super(parts.join(', '));
    this.name = 'PosFetchError';
    this.reason = reason;
    this.page = page;
    this.status = status;
  }
}

export type CatalogConfigCode =
  | 'pos-base-url'
  | 'missing-api-key'
  | 'currency-unknown'
  | 'currency-unsupported'
  | 'snapshot-missing'
  | 'snapshot-invalid'
  | 'baseline-missing'
  | 'build-info-url'
  | 'usage';

/** The catalog cannot be built with the current configuration (env, files). */
export class CatalogConfigError extends Error {
  readonly code: CatalogConfigCode;

  constructor(code: CatalogConfigCode, message: string) {
    super(`${code}: ${message}`);
    this.name = 'CatalogConfigError';
    this.code = code;
  }
}
