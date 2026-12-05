// The shop's only hotline is 0799 169 486. Another number (0905 041 035) and the Google Maps
// listing that carries it must never reach the site: not in the sources, not in the build.
// The number is matched in phone shape, with or without separators or the +84 prefix, and never
// inside a longer word or id: the catalog snapshot holds the UUID "…-090573a241da", which is not
// a phone number. Only the two workshop map links (src/config/site.ts) may be used; any other
// Google Maps URL (a place, a search, a short link) is reported.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const SEP = String.raw`[\s.\-]?`;
/** Phone-shaped forms of the forbidden number, and its parts the request names ("0905", "041 035"). */
export const FORBIDDEN_PHONE_PATTERNS = [
  new RegExp(String.raw`(?<![\w-])(?:\+?84${SEP}|0)905${SEP}041${SEP}035(?![\w-])`, 'u'),
  new RegExp(String.raw`(?<![\w-])0905(?![\w-])`, 'u'),
  new RegExp(String.raw`(?<![\w-])041${SEP}035(?![\w-])`, 'u'),
];

/** Every forbidden-number match in `text` (empty when clean). */
export function findForbiddenPhone(text) {
  return FORBIDDEN_PHONE_PATTERNS.flatMap((re) => {
    const m = text.match(re);
    return m ? [m[0]] : [];
  });
}

/** The two workshop map links given by the shop. */
export const ALLOWED_MAP_URLS = ['https://maps.app.goo.gl/YMZACVKR5y1SdcBb8', 'https://maps.app.goo.gl/B9JwCa4grUPTy7Wz5'];

const MAP_URL = /(?:https?:)?\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|g\.page)[^\s"'<>`)\\]*/giu;

/** Every Google Maps URL in `text`, as written (query and template parts included). */
export const mapUrls = (text) => [...text.matchAll(MAP_URL)].map((m) => m[0]);

/** Text files under `dir` (recursive): [{ file, text }]. A file with a NUL byte is binary and skipped. */
export function textFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name))
    .flatMap((file) => {
      const bytes = readFileSync(file);
      return bytes.includes(0) ? [] : [{ file, text: bytes.toString('utf8') }];
    });
}
