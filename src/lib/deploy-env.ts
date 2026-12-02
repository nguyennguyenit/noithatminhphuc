// Which deployment a build is for. `DEPLOY_ENV=production` marks the production build on any
// host; `VERCEL_ENV=production` (set by Vercel) is still accepted. Surrounding whitespace is
// ignored (a value pasted with a trailing newline); case is not. Anything else, including
// `VERCEL_ENV=preview`, `Production` or neither variable, is not production.

export function isProductionBuild(env: Record<string, string | undefined>): boolean {
  return env.DEPLOY_ENV?.trim() === 'production' || env.VERCEL_ENV?.trim() === 'production';
}
