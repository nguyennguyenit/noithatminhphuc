// Process helpers. Everything here acts on PIDs this harness recorded; nothing
// matches processes by name.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';

export function alive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// macOS ships lsof in /usr/sbin, Ubuntu in /usr/bin; both are often missing
// from a minimal PATH. Candidate paths are injectable so tests do not depend
// on the real binary's location. A missing lsof is an error, not "port free".
export const DEFAULT_LSOF_CANDIDATES = ['/usr/sbin/lsof', '/usr/bin/lsof'];

export function resolveLsof(options = {}) {
  if (typeof options.resolve === 'function') return options.resolve();
  const explicit = Object.hasOwn(options, 'candidates');
  const candidates = explicit ? (options.candidates ?? []) : DEFAULT_LSOF_CANDIDATES;
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  if (explicit) return null;
  return 'lsof';
}

function missingLsofError(port, bin) {
  const where = bin ? ` at ${bin}` : '';
  return new Error(`lsof not found${where}; cannot tell who is listening on port ${port}`);
}

// PIDs listening on a TCP port (empty array when the port is free).
// Throws if lsof cannot be resolved or executed — never treat a missing
// binary as an empty listener list.
export function listenerPids(port, options = {}) {
  const bin = resolveLsof(options);
  if (!bin) throw missingLsofError(port);
  try {
    const out = execFileSync(bin, ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { encoding: 'utf8' });
    return [...new Set(out.split('\n').filter(Boolean).map(Number))];
  } catch (err) {
    if (err && err.code === 'ENOENT') throw missingLsofError(port, bin);
    // lsof exits 1 when nothing matches (port is free).
    if (err && err.status === 1) return [];
    throw err;
  }
}

export function describePid(pid) {
  try {
    return execFileSync('ps', ['-o', 'pid=,ppid=,command=', '-p', String(pid)], { encoding: 'utf8' }).trim();
  } catch {
    return `${pid} (gone)`;
  }
}

// pid plus all of its descendants.
export function processTree(rootPid) {
  const out = execFileSync('ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8' });
  const children = new Map();
  for (const line of out.split('\n')) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number);
    if (!pid) continue;
    if (!children.has(ppid)) children.set(ppid, []);
    children.get(ppid).push(pid);
  }
  const tree = [];
  const stack = [rootPid];
  while (stack.length) {
    const p = stack.pop();
    tree.push(p);
    for (const c of children.get(p) || []) stack.push(c);
  }
  return tree;
}

export function spawnDetached(cmd, args, { cwd, env, logFile }) {
  const fd = fs.openSync(logFile, 'a');
  const child = spawn(cmd, args, { cwd, env, detached: true, stdio: ['ignore', fd, fd] });
  child.unref();
  fs.closeSync(fd);
  return child.pid;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// SIGTERM the recorded root and its descendants, escalate to SIGKILL after 8s.
export async function killTree(rootPid, extraPids = []) {
  if (!rootPid && !extraPids.length) return { signalled: [], survivors: [] };
  const targets = [...new Set([...(alive(rootPid) ? processTree(rootPid) : []), ...extraPids.filter(alive)])];
  const signalled = [];
  for (const p of targets) {
    try {
      process.kill(p, 'SIGTERM');
      signalled.push({ pid: p, signal: 'SIGTERM' });
    } catch { /* already gone */ }
  }
  for (let i = 0; i < 40 && targets.some(alive); i++) await sleep(200);
  for (const p of targets.filter(alive)) {
    try {
      process.kill(p, 'SIGKILL');
      signalled.push({ pid: p, signal: 'SIGKILL' });
    } catch { /* gone */ }
  }
  await sleep(300);
  return { signalled, survivors: targets.filter(alive) };
}

export { sleep };
