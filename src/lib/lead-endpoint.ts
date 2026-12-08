// Lead form endpoint (Formspree), read from the FORMSPREE_ENDPOINT env var at render time.
// Where it comes from depends on when the page renders:
// - /lien-he renders on demand in the Worker: the runtime variable (process.env, filled from the
//   Worker env by nodejs_compat, as for /api/*), else the value the build saw;
// - prerendered pages (the footer newsletter everywhere else) render at build time: the build
//   variable. So production needs FORMSPREE_ENDPOINT both as a build and as a runtime variable.
// Never hardcode the endpoint. Only an absolute URL is accepted: a bare form id or a URL
// without scheme would make the browser post the lead to this site and lose it.
// Leads carry customer name, phone, email and message, so outside development the endpoint
// must be https; plain http is allowed only on loopback (local mock, verification harness).
// Returns null when unset or rejected; callers then disable the form instead of posting nowhere.

const LOOPBACK_HOSTS: Record<string, true> = { localhost: true, '127.0.0.1': true, '[::1]': true };

export function resolveLeadEndpoint(raw: string | undefined, { isDev }: { isDev: boolean }): string | null {
  let url: URL;
  try {
    url = new URL((raw ?? '').trim());
  } catch {
    return null;
  }
  if (url.protocol === 'https:') return url.href;
  if (url.protocol === 'http:' && (isDev || Object.hasOwn(LOOPBACK_HOSTS, url.hostname))) return url.href;
  return null;
}

let warned = false;

/** The endpoint from the runtime env first (unless empty or blank), then the value the build saw. */
export function leadEndpointFor(runtimeEnv: Record<string, string | undefined>, buildValue: string | undefined, { isDev }: { isDev: boolean }): string | null {
  return resolveLeadEndpoint(runtimeEnv.FORMSPREE_ENDPOINT?.trim() || buildValue, { isDev });
}

/** The endpoint for this render: process.env (the Worker env at request time), then the build value Vite inlines. */
export function getLeadEndpoint(): string | null {
  const endpoint = leadEndpointFor(process.env, import.meta.env.FORMSPREE_ENDPOINT, { isDev: import.meta.env.DEV });
  if (!endpoint && !warned) {
    warned = true;
    console.error('[lead-endpoint] FORMSPREE_ENDPOINT is missing or not an https URL; lead forms are disabled.');
  }
  return endpoint;
}
