// Lifecycle of the weekly snapshot pull request (scripts/catalog-snapshot-pr.sh), against a local
// bare repository as origin and a fake `gh` (tests/helpers/fake-gh.mjs). Each run starts from a
// fresh shallow clone of main, like actions/checkout in the workflow.
// Cases: first run opens the PR; a second run updates the open PR and keeps a reviewer's commit;
// after the PR was merged or closed a new PR is opened; a concurrent push is never overwritten.
// SNAPSHOT_PR_SCRIPT overrides the script under test (used to reproduce the old workflow step).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = process.env.SNAPSHOT_PR_SCRIPT || fileURLToPath(new URL('../scripts/catalog-snapshot-pr.sh', import.meta.url));
const FAKE_GH = fileURLToPath(new URL('./helpers/fake-gh.mjs', import.meta.url));
const BRANCH = 'chore/catalog-snapshot';
const SNAP = 'src/data/catalog-snapshot.json';
const META = 'src/data/catalog-snapshot.meta.json';
const TEST_FILE = 'tests/catalog-snapshot-real.test.mjs';

const gitEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
for (const k of Object.keys(gitEnv)) if (k.startsWith('GIT_') && !['GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM', 'GIT_TERMINAL_PROMPT'].includes(k)) delete gitEnv[k];
const ID = ['-c', 'user.name=t', '-c', 'user.email=t@test', '-c', 'commit.gpgsign=false'];
const git = (cwd, ...args) => execFileSync('git', [...ID, ...args], { cwd, env: gitEnv, encoding: 'utf8' }).trim();

function setup() {
  const root = mkdtempSync(path.join(tmpdir(), 'snapshot-pr-'));
  const origin = path.join(root, 'origin.git');
  git(root, 'init', '--quiet', '--bare', '-b', 'main', origin);
  const seed = path.join(root, 'seed');
  git(root, 'init', '--quiet', '-b', 'main', seed);
  mkdirSync(path.join(seed, 'src/data'), { recursive: true });
  mkdirSync(path.join(seed, 'tests'), { recursive: true });
  writeFileSync(path.join(seed, SNAP), '{"v":0}\n');
  writeFileSync(path.join(seed, META), '{"fetchedAt":"0"}\n');
  writeFileSync(path.join(seed, TEST_FILE), 'const SHA = "old";\n');
  git(seed, 'add', '.');
  git(seed, 'commit', '--quiet', '-m', 'main');
  git(seed, 'remote', 'add', 'origin', `file://${origin}`);
  git(seed, 'push', '--quiet', 'origin', 'main');
  const bin = path.join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\nexec "${process.execPath}" "${FAKE_GH}" "$@"\n`);
  chmodSync(path.join(bin, 'gh'), 0o755);
  const stateFile = path.join(root, 'gh-state.json');
  writeFileSync(stateFile, JSON.stringify({ prs: [], calls: [] }));
  let runs = 0;
  return {
    root,
    origin,
    stateFile,
    state: () => JSON.parse(readFileSync(stateFile, 'utf8')),
    setState: (fn) => {
      const s = JSON.parse(readFileSync(stateFile, 'utf8'));
      fn(s);
      writeFileSync(stateFile, JSON.stringify(s));
    },
    remoteTip: () => {
      const out = git(root, 'ls-remote', '--heads', `file://${origin}`, `refs/heads/${BRANCH}`);
      return out ? out.split(/\s+/)[0] : '';
    },
    mainTip: () => git(root, 'ls-remote', `file://${origin}`, 'refs/heads/main').split(/\s+/)[0],
    show: (rev, file) => git(origin, 'show', `${rev}:${file}`),
    parentOf: (rev) => git(origin, 'rev-parse', `${rev}^`),
    /** A human clone of the snapshot branch that commits one change and pushes it. */
    pushAsReviewer: (content, name = `reviewer-${runs}`) => {
      const dir = path.join(root, name);
      git(root, 'clone', '--quiet', '--branch', BRANCH, `file://${origin}`, dir);
      writeFileSync(path.join(dir, TEST_FILE), content);
      git(dir, 'commit', '--quiet', '-am', 'reviewer: update test constants');
      git(dir, 'push', '--quiet', 'origin', BRANCH);
      return git(dir, 'rev-parse', 'HEAD');
    },
    /** Runs the publisher from a fresh shallow clone of main holding snapshot `v`. */
    publish: (v, extraEnv = {}) => {
      runs++;
      const runner = path.join(root, `runner-${runs}`);
      git(root, 'clone', '--quiet', '--depth', '1', '--branch', 'main', `file://${origin}`, runner);
      writeFileSync(path.join(runner, SNAP), `{"v":${v}}\n`);
      writeFileSync(path.join(runner, META), `{"fetchedAt":"${v}"}\n`);
      const temp = path.join(root, `temp-${runs}`);
      mkdirSync(temp);
      writeFileSync(path.join(temp, 'summary.md'), `snapshot v${v}\n`);
      const r = spawnSync('bash', [SCRIPT, path.join(temp, 'summary.md')], {
        cwd: runner,
        env: { ...gitEnv, PATH: `${path.join(root, 'bin')}:${process.env.PATH}`, FAKE_GH_STATE: stateFile, RUNNER_TEMP: temp, GH_TOKEN: 'fake', ...extraEnv },
        encoding: 'utf8',
      });
      return { code: r.status, out: `${r.stdout}${r.stderr}` };
    },
  };
}

function withRepo(fn) {
  const repo = setup();
  try {
    fn(repo);
  } finally {
    rmSync(repo.root, { recursive: true, force: true });
  }
}

const openPrs = (s) => s.prs.filter((p) => p.state === 'OPEN');

test('first run: creates the branch from main and opens one PR', () => withRepo((r) => {
  const res = r.publish(1);
  assert.equal(res.code, 0, res.out);
  const tip = r.remoteTip();
  assert.ok(tip);
  assert.equal(r.parentOf(tip), r.mainTip());
  assert.equal(r.show(tip, SNAP), '{"v":1}');
  assert.equal(r.show(tip, META), '{"fetchedAt":"1"}');
  const s = r.state();
  assert.equal(s.prs.length, 1);
  assert.deepEqual([s.prs[0].head, s.prs[0].base, s.prs[0].state], [BRANCH, 'main', 'OPEN']);
  assert.equal(s.prs[0].body, 'snapshot v1\n');
}));

test('second run with the PR open: updates it on top of the branch, keeping the reviewer commit', () => withRepo((r) => {
  assert.equal(r.publish(1).code, 0);
  const reviewer = r.pushAsReviewer('const SHA = "reviewed";\n');
  const res = r.publish(2);
  assert.equal(res.code, 0, res.out);
  const tip = r.remoteTip();
  assert.equal(r.parentOf(tip), reviewer, 'new commit sits on the reviewer commit');
  assert.equal(r.show(tip, TEST_FILE), 'const SHA = "reviewed";');
  assert.equal(r.show(tip, SNAP), '{"v":2}');
  const s = r.state();
  assert.equal(s.prs.length, 1, 'no second PR');
  assert.equal(s.prs[0].edits, 1);
  assert.equal(s.prs[0].body, 'snapshot v2\n');
}));

test('after the PR was merged or closed: the branch restarts from main and a new PR is opened', () => {
  // Merged with the head branch deleted (GitHub "automatically delete head branches"), merged
  // with the branch kept, and closed without merging.
  for (const [closedState, deleteBranch] of [['MERGED', true], ['MERGED', false], ['CLOSED', false]]) {
    const label = `${closedState}${deleteBranch ? ', branch deleted' : ''}`;
    withRepo((r) => {
      assert.equal(r.publish(1).code, 0);
      r.setState((s) => { s.prs[0].state = closedState; });
      if (deleteBranch) git(r.origin, 'update-ref', '-d', `refs/heads/${BRANCH}`);
      const res = r.publish(2);
      assert.equal(res.code, 0, `${label}: ${res.out}`);
      const tip = r.remoteTip();
      assert.equal(r.parentOf(tip), r.mainTip(), label);
      assert.equal(r.show(tip, SNAP), '{"v":2}');
      const s = r.state();
      assert.equal(s.prs[0].edits, 0, `${label}: the closed PR is not edited`);
      assert.equal(s.prs.length, 2, `${label}: a new PR is opened`);
      assert.equal(openPrs(s).length, 1);
      assert.equal(openPrs(s)[0].number, 2);
    });
  }
});

test('a push made by someone else while the script runs is not overwritten', () => withRepo((r) => {
  assert.equal(r.publish(1).code, 0);
  const racer = path.join(r.root, 'racer');
  const race = [
    `git clone --quiet --branch ${BRANCH} file://${r.origin} ${racer}`,
    `echo 'const SHA = "concurrent";' > ${racer}/${TEST_FILE}`,
    `git -C ${racer} -c user.name=x -c user.email=x@test -c commit.gpgsign=false commit --quiet -am concurrent`,
    `git -C ${racer} push --quiet origin ${BRANCH}`,
  ].join(' && ');
  const res = r.publish(2, { FAKE_GH_ON_LIST: race });
  assert.notEqual(res.code, 0, 'the lease rejects the push');
  const tip = r.remoteTip();
  assert.equal(r.show(tip, TEST_FILE), 'const SHA = "concurrent";', 'the concurrent commit is still the tip');
  assert.equal(r.show(tip, SNAP), '{"v":1}');
}));

test('a rerun with the same snapshot on the open PR pushes nothing and only refreshes the PR', () => withRepo((r) => {
  assert.equal(r.publish(1).code, 0);
  const before = r.remoteTip();
  const res = r.publish(1);
  assert.equal(res.code, 0, res.out);
  assert.equal(r.remoteTip(), before);
  assert.equal(r.state().prs.length, 1);
}));
