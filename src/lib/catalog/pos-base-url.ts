// Base URL of the Pancake POS Open API. The API key is sent as a query parameter, so any
// other host would receive the key. Accepted (checked on the parsed URL; Fable acceptance A4):
//   - production: https://pos.pages.fm/api/v1 (default port, optional trailing slash);
//   - a test/harness mock: http on 127.0.0.1, localhost or [::1], any port and path.
// Neither may carry userinfo, query or hash. Errors never echo the raw value.
import { CatalogConfigError } from './errors.ts';

export const POS_DEFAULT_BASE_URL = 'https://pos.pages.fm/api/v1';

const LOOPBACK_HOSTS: Record<string, true> = { '127.0.0.1': true, localhost: true, '[::1]': true };

export function resolvePosBaseUrl(raw: string | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) return POS_DEFAULT_BASE_URL;
  const reject = () => new CatalogConfigError('pos-base-url', `PANCAKE_POS_BASE_URL must be ${POS_DEFAULT_BASE_URL} or an http loopback mock`);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw reject();
  }
  if (url.username || url.password || url.search || url.hash) throw reject();
  if (url.protocol === 'https:' && url.hostname === 'pos.pages.fm' && url.port === '' && /^\/api\/v1\/?$/.test(url.pathname)) {
    return POS_DEFAULT_BASE_URL;
  }
  if (url.protocol === 'http:' && Object.hasOwn(LOOPBACK_HOSTS, url.hostname)) return url.href.replace(/\/+$/, '');
  throw reject();
}
