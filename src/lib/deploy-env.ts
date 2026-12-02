// Which deployment a build is for. `DEPLOY_ENV=production` marks the production build on any
// host; `VERCEL_ENV=production` (set by Vercel) is still accepted. Anything else, including
// `VERCEL_ENV=preview` or neither variable, is not production.

export function isProductionBuild(env: Record<string, string | undefined>): boolean {
  return env.DEPLOY_ENV === 'production' || env.VERCEL_ENV === 'production';
}
