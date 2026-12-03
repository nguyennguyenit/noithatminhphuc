// wrangler.jsonc parsed for tests. Comments in that file sit on their own lines (`//`), so
// dropping those lines leaves plain JSON; a comment at the end of a line would fail the parse.
import { readFileSync } from 'node:fs';

export const wranglerConfig = () =>
  JSON.parse(readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n'));
