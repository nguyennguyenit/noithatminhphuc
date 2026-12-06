// Finds shop policy wording written outside src/data/shop-policy.json. Everything it looks for is
// derived from that file, never from a hand-written list of policy phrases:
// - each claim sentence (case, whitespace and the final "." do not matter);
// - each quantity in a claim ("1 năm", "7 ngày"), in digits or words ("một năm") and in its
//   equivalent unit ("12 tháng", "1 tuần");
// - each time range in a claim ("8h–20h"), in any notation: 8h, 8g, 8 giờ, 8:00, 08:00, 8h00,
//   8am / 8pm, 8 giờ sáng / chiều / tối, joined by –, -, —, ~, "đến", "tới", or written as two
//   nearby values such as `opens: '08:00', closes: '20:00'`.
// A lone time ("20:00 UTC" in a cron comment) is not a hit: only the claim's open-close pair is.
// The value readers (quantities, times, ranges) live in src/lib/shop-policy/claim-values.ts: the blog
// content gate reads claim values the same way at build time.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { normalize, quantities, sameAmount, timeRanges, timeTokens } from '../../src/lib/shop-policy/claim-values.ts';

export { normalize, quantities, timeRanges, timeTokens };

export const POLICY_FILE = 'src/data/shop-policy.json';

/**
 * What to look for, per claim of the policy data: its sentence, its quantities and its time ranges.
 * `leftoverDigits` lists digits of the claim no quantity or range accounts for, so a claim worded in
 * a way this file cannot read is reported instead of silently checked by its sentence only.
 */
export function policyNeedles(policy) {
  return Object.entries(policy.claims).map(([id, claim]) => {
    const text = normalize(claim.text);
    const qs = quantities(text);
    const rs = timeRanges(text, { nearby: true });
    let rest = text;
    for (const span of [...qs, ...rs].sort((x, y) => y.start - x.start)) rest = rest.slice(0, span.start) + rest.slice(span.end);
    return {
      id,
      sentence: text.replace(/\.$/u, ''),
      quantities: qs.map(({ n, unit }) => ({ n, unit })),
      ranges: rs.map(({ open, close }) => ({ open, close })),
      leftoverDigits: rest.match(/\d+/gu) ?? [],
    };
  });
}

/** Every policy wording of `files` ([{ path, text }]) outside the policy file: [{ path, claim, kind, found }]. */
export function findHardcodedPolicy(files, policy) {
  const needles = policyNeedles(policy);
  const hits = [];
  for (const file of files) {
    if (file.path === POLICY_FILE) continue;
    const text = normalize(file.text);
    const qs = quantities(text);
    const rs = timeRanges(text, { nearby: true });
    for (const needle of needles) {
      if (text.includes(needle.sentence)) hits.push({ path: file.path, claim: needle.id, kind: 'sentence', found: needle.sentence });
      for (const q of qs) {
        if (needle.quantities.some((want) => sameAmount(want, q))) hits.push({ path: file.path, claim: needle.id, kind: 'quantity', found: text.slice(q.start, q.end) });
      }
      for (const r of rs) {
        if (needle.ranges.some((want) => want.open === r.open && want.close === r.close)) hits.push({ path: file.path, claim: needle.id, kind: 'hours', found: text.slice(r.start, r.end) });
      }
    }
  }
  return hits;
}

const TEXT_FILE = /\.(?:astro|[cm]?[jt]sx?|json|md|mdx|html|css|svg|txt|ya?ml)$/u;

/** Every text file under `dir` of `repo` (repo-relative POSIX paths), read as UTF-8. */
export function readTextTree(repo, dir = 'src') {
  const out = [];
  const walk = (rel) => {
    for (const entry of readdirSync(path.join(repo, rel), { withFileTypes: true })) {
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile() && TEXT_FILE.test(entry.name)) out.push({ path: child, text: readFileSync(path.join(repo, child), 'utf8') });
    }
  };
  walk(dir);
  return out;
}

export const readPolicy = (repo) => JSON.parse(readFileSync(path.join(repo, POLICY_FILE), 'utf8'));
