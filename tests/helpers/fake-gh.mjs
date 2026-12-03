#!/usr/bin/env node
// Stand-in for the GitHub CLI in tests of scripts/catalog-snapshot-pr.sh: pull requests live in a
// JSON file ($FAKE_GH_STATE), nothing reaches GitHub. Supports only what the publisher (and the
// workflow step it replaced) call: pr view|list|create|edit.
// $FAKE_GH_ON_LIST: shell command run once during `pr list` (simulates a concurrent push).
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const stateFile = process.env.FAKE_GH_STATE;
const state = JSON.parse(readFileSync(stateFile, 'utf8'));
const [cmd, sub, ...rest] = process.argv.slice(2);
const opt = (name) => {
  const i = rest.indexOf(name);
  return i === -1 ? undefined : rest[i + 1];
};
const save = () => writeFileSync(stateFile, JSON.stringify(state, null, 2));
state.calls.push([cmd, sub, ...rest].join(' '));

if (cmd !== 'pr') {
  process.stderr.write(`fake gh: unsupported ${cmd}\n`);
  process.exit(2);
}
const byTarget = (t) => (/^\d+$/.test(t) ? state.prs.find((p) => p.number === Number(t)) : state.prs.findLast((p) => p.head === t));

switch (sub) {
  case 'view': {
    // Like gh: a branch name resolves to its latest PR in any state.
    const pr = byTarget(rest[0]);
    save();
    if (!pr) {
      process.stderr.write('no pull requests found\n');
      process.exit(1);
    }
    process.stdout.write(`${JSON.stringify({ number: pr.number, state: pr.state })}\n`);
    break;
  }
  case 'list': {
    if (process.env.FAKE_GH_ON_LIST && !state.raced) {
      state.raced = true;
      execSync(process.env.FAKE_GH_ON_LIST, { stdio: 'ignore', shell: '/bin/bash' });
    }
    const head = opt('--head');
    const base = opt('--base');
    const st = (opt('--state') ?? 'open').toUpperCase();
    const found = state.prs.filter((p) => (!head || p.head === head) && (!base || p.base === base) && (st === 'ALL' || p.state === st));
    save();
    if (opt('--jq') === '.[0].number // empty') process.stdout.write(found.length ? `${found[0].number}\n` : '');
    else process.stdout.write(`${JSON.stringify(found.map((p) => ({ number: p.number })))}\n`);
    break;
  }
  case 'create': {
    const pr = { number: state.prs.length + 1, head: opt('--head'), base: opt('--base'), state: 'OPEN', title: opt('--title'), body: readFileSync(opt('--body-file'), 'utf8'), edits: 0 };
    state.prs.push(pr);
    save();
    process.stdout.write(`https://github.test/pull/${pr.number}\n`);
    break;
  }
  case 'edit': {
    const pr = byTarget(rest[0]);
    if (!pr) {
      save();
      process.exit(1);
    }
    pr.title = opt('--title') ?? pr.title;
    pr.body = readFileSync(opt('--body-file'), 'utf8');
    pr.edits++;
    save();
    break;
  }
  default:
    process.stderr.write(`fake gh: unsupported pr ${sub}\n`);
    process.exit(2);
}
