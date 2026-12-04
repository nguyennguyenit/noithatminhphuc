// The src text scans (tests/props/policy-phrases-fail-closed.test.mjs and
// tests/shop-facts-single-source.test.mjs) skip a blog post only when the blog collection would
// treat it as a draft: src/content/blog/<name>.md whose frontmatter parses and passes blogPostSchema
// with draft true (a post without the flag is a draft). Everything else stays scanned, fail-closed:
// a published post, a file the collection does not load (subfolder, .mdx), a frontmatter that does
// not parse or fails the schema, and any path that merely looks like the content-gate matcher.
// The bug this was written for: at df65a661 the policy scan read every .md under src, so the draft
// fixture tests/fixtures/blog/bai-nhap-kiem-thu.md (placeholders and a policy sentence, which the
// README allows in a merged draft) dropped into src/content/blog/ turned `pnpm test` red.
// Each case runs the real guard files on a throwaway copy of the tree with the files added under
// src/, so the working tree is never touched, whatever the outcome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const GUARDS = ['tests/props/policy-phrases-fail-closed.test.mjs', 'tests/shop-facts-single-source.test.mjs'];
const DEPS = ['node', 'modules'].join('_');
const DRAFT = readFileSync(new URL('fixtures/blog/bai-nhap-kiem-thu.md', import.meta.url), 'utf8');
const DRAFT_PATH = 'content/blog/bai-nhap-kiem-thu.md';
const POLICY_LINE = 'src/content/blog/bai-nhap-kiem-thu.md:14: giao hàng / giao tận nơi';
const asPublished = (source) => source.replace(/^draft: true$/m, 'draft: false');

/** Runs the src guards on a copy of the tree with `files` ({ path under src: text }) added. */
function runGuards(files) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'src-scan-drafts-')));
  try {
    for (const rel of ['package.json', 'src', 'tests/helpers', ...GUARDS]) {
      mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      cpSync(path.join(ROOT, rel), path.join(dir, rel), { recursive: true });
    }
    symlinkSync(path.join(ROOT, DEPS), path.join(dir, DEPS), 'dir');
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(dir, 'src', rel)), { recursive: true });
      writeFileSync(path.join(dir, 'src', rel), text);
    }
    // A top-level run: node:test reports nothing for the files of a nested run (NODE_TEST_CONTEXT).
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...GUARDS], { cwd: dir, env, encoding: 'utf8' });
    return { status: r.status, output: `${r.stdout}${r.stderr}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('positive control: the guards pass on the tree as it is', () => {
  const { status, output } = runGuards({});
  assert.equal(status, 0, output);
});

test('the draft fixture in src/content/blog/ is skipped: the guards pass', () => {
  assert.match(DRAFT, /^draft: true$/m, 'positive control: the fixture is a draft');
  const { status, output } = runGuards({ [DRAFT_PATH]: DRAFT });
  assert.equal(status, 0, output);
});

test('the same post published (draft: false) is scanned: the guards fail on its policy line', () => {
  const { status, output } = runGuards({ [DRAFT_PATH]: asPublished(DRAFT) });
  assert.notEqual(status, 0, output);
  assert.ok(output.includes(POLICY_LINE), output);
});

test('a post without the draft flag is a draft (schema default): the guards pass', () => {
  const { status, output } = runGuards({ [DRAFT_PATH]: DRAFT.replace(/^draft: true\n/m, '') });
  assert.equal(status, 0, output);
});

// Warranty period and an hour range: the shop-facts scan's own patterns, beside the policy words.
const FACTS = 'Bảo hành 1 năm. Mở cửa 8h-20h.';
const withFacts = (source) => `${source.trimEnd()}\n\n${FACTS}\n`;

test('the shop-facts scan skips a draft too, and reads a published post', () => {
  const draft = runGuards({ [DRAFT_PATH]: withFacts(DRAFT) });
  assert.equal(draft.status, 0, draft.output);
  const published = runGuards({ [DRAFT_PATH]: withFacts(asPublished(DRAFT)) });
  assert.notEqual(published.status, 0, published.output);
  for (const name of ['no warranty period written outside the data', 'no hour range written outside the data']) assert.ok(published.output.includes(`✖ ${name}`), `${name}: ${published.output}`);
  assert.ok(published.output.includes(`src/content/blog/bai-nhap-kiem-thu.md:16: ${FACTS}`), published.output);
});

test('fail-closed: a draft the blog collection would not load as one is scanned', () => {
  const noTitle = DRAFT.replace(/^title: .*\n/m, '');
  const cases = {
    'content/blog/sub/bai-trong-thu-muc-con.md': DRAFT, // the loader reads one level only
    'content/blog/bai-mdx.mdx': DRAFT, // the loader reads *.md only
    'content/blog/bai-thieu-title.md': noTitle, // fails blogPostSchema
    'content/blog/bai-draft-chuoi.md': DRAFT.replace(/^draft: true$/m, 'draft: "true"'), // not a boolean
    'content/blog/bai-khong-frontmatter.md': DRAFT.replace(/^---\n/, ''), // no frontmatter block
    'content/blog/bai-yaml-hong.md': DRAFT.replace(/^title: .*$/m, 'title: [chưa đóng'), // YAML error
  };
  for (const [rel, text] of Object.entries(cases)) {
    const { status, output } = runGuards({ [rel]: text });
    assert.notEqual(status, 0, `${rel}: ${output}`);
    assert.ok(output.includes(`src/${rel}:`), `${rel} not reported: ${output}`);
  }
});

test('only the exact content-gate path is exempt: look-alike paths are scanned', () => {
  for (const rel of ['lib/foo/content-gate.ts', 'lib/blog/content-gate.extra.ts', 'lib/blog/sub/content-gate.ts', 'content/blog/content-gate.ts']) {
    const { status, output } = runGuards({ [rel]: 'export const x = "Giao hàng tận nơi, showroom Hà Nội";\n' });
    assert.notEqual(status, 0, `${rel}: ${output}`);
    assert.ok(output.includes(`src/${rel}:1: giao hàng / giao tận nơi`), `${rel} not reported: ${output}`);
  }
});
