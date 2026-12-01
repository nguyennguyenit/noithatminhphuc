// Preloaded via NODE_OPTIONS into every `node verify.mjs <step>` child that prove() spawns.
// Stubs ONLY launch/doctor/drive/cleanup (they need astro dev + Sanity + Chromium).
// `prove` (parent) and `static-check` run the real code untouched.
import fs from 'node:fs'; import path from 'node:path';
const sub = process.argv[2];
if (['launch', 'doctor', 'drive', 'cleanup'].includes(sub)) {
  const ev = path.join(process.env.VERIFY_EVIDENCE_DIR, process.env.VERIFY_RUN_ID);
  if (sub === 'drive') { fs.mkdirSync(path.join(ev, process.argv[3]), { recursive: true }); fs.writeFileSync(path.join(ev, process.argv[3], 'stub.png'), 'png'); }
  console.log(`[stub] ${sub} ${process.argv.slice(3).join(' ')} -> exit 0`);
  process.exit(0);
}
