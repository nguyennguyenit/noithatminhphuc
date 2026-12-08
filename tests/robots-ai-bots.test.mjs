// public/robots.txt (served as /robots.txt, a static file no redirect rule touches) read the way
// RFC 9309 crawlers read it: a crawler obeys the one group naming its product token (case-
// insensitive), else the `*` group; inside it the longest matching rule wins, Allow on a tie.
// Every AI crawler and assistant on the list has its own group: allowed everywhere but /api/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROBOTS = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
const SITEMAP = 'Sitemap: https://www.noithatminhphuc.com/sitemap-index.xml';
const AI_BOTS = [
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai',
  'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Amazonbot', 'Bytespider',
  'cohere-ai', 'Meta-ExternalAgent', 'DuckAssistBot', 'MistralAI-User',
];

/** Groups of robots.txt: [{ agents: [token], rules: [{ allow, path }] }] (RFC 9309 §2.1). */
function parseRobots(text) {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const at = line.indexOf(':');
    if (at < 0) continue;
    const key = line.slice(0, at).trim().toLowerCase();
    const value = line.slice(at + 1).trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if ((key === 'allow' || key === 'disallow') && current) current.rules.push({ allow: key === 'allow', path: value });
    }
  }
  return groups;
}

const ruleRegExp = (p) => new RegExp(`^${p.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*').replace(/\\\$$/, '$')}`);

/** True when `agent` may fetch `path` under `groups`. */
function allowed(groups, agent, path) {
  const own = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const group = own.length ? own : groups.filter((g) => g.agents.includes('*'));
  const rules = group.flatMap((g) => g.rules).filter((r) => r.path && ruleRegExp(r.path).test(path));
  if (!rules.length) return true;
  rules.sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return rules[0].allow;
}

const groups = parseRobots(ROBOTS);

test('the evaluator follows RFC 9309: own group over *, longest rule, Allow on a tie', () => {
  const g = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: GoodBot\nAllow: /\nDisallow: /private/\nAllow: /private/ok\n');
  assert.equal(allowed(g, 'OtherBot', '/'), false);
  assert.equal(allowed(g, 'goodbot', '/x'), true);
  assert.equal(allowed(g, 'GoodBot', '/private/a'), false);
  assert.equal(allowed(g, 'GoodBot', '/private/ok'), true);
});

test('every listed AI crawler has its own group: / and the catalog allowed, /api/ disallowed', () => {
  const named = groups.flatMap((g) => g.agents).filter((a) => a !== '*');
  assert.deepEqual([...named].sort(), AI_BOTS.map((b) => b.toLowerCase()).sort(), 'exactly the listed bots, each named once');
  for (const bot of AI_BOTS) {
    const own = groups.filter((g) => g.agents.includes(bot.toLowerCase()));
    assert.equal(own.length, 1, `${bot}: one group of its own`);
    assert.deepEqual(own[0].rules, [{ allow: true, path: '/' }, { allow: false, path: '/api/' }], bot);
    for (const p of ['/', '/san-pham/', '/san-pham/ghe-cafe/ghe-camping/', '/lien-he/', '/llms.txt', '/sitemap-index.xml']) assert.equal(allowed(groups, bot, p), true, `${bot} ${p}`);
    for (const p of ['/api/', '/api/pos-webhook', '/api/rebuild-cron']) assert.equal(allowed(groups, bot, p), false, `${bot} ${p}`);
  }
});

test('the * group is unchanged, nothing but /api/ is disallowed, and the sitemap line stays', () => {
  const star = groups.filter((g) => g.agents.includes('*'));
  assert.equal(star.length, 1);
  assert.deepEqual(star[0].rules, [{ allow: true, path: '/' }, { allow: false, path: '/api/' }]);
  assert.equal(allowed(groups, 'Googlebot', '/san-pham/'), true);
  assert.equal(allowed(groups, 'Googlebot', '/api/pos-webhook'), false);
  assert.deepEqual([...new Set(groups.flatMap((g) => g.rules).filter((r) => !r.allow).map((r) => r.path))], ['/api/']);
  assert.deepEqual(ROBOTS.split('\n').filter((l) => /^sitemap:/i.test(l.trim())), [SITEMAP]);
});
