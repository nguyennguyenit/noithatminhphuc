#!/usr/bin/env bash
# Lighthouse SEO score of the static pages, measured locally (plan phase 05).
#   scripts/lighthouse-seo.sh <evidence-dir>          (port: LIGHTHOUSE_PORT, default 4380)
# Builds from the committed snapshot with PUBLIC_SITE_URL on the loopback origin (canonicals on
# the measured host), serves the static output (STATIC_DIR in tests/helpers/build-output.mjs) on 127.0.0.1:<port>, runs lighthouse@13.6.0
# per page and checks score == 1. Refuses (exit 2) before building when the port already has a
# listener or cannot be checked (Node connects to and binds 127.0.0.1:<port>; no lsof needed), and
# measures only after the server answers with this run's token, so an older server is never
# measured. Rebuild with the default site afterwards before `pnpm test:dist`. A local score is
# not the live score; measure live after deploy with the same lighthouse command.
set -u
E="${1:?usage: scripts/lighthouse-seo.sh <evidence-dir>}"
PORT="${LIGHTHOUSE_PORT:-4380}"
ORIGIN="http://127.0.0.1:$PORT"
PAGES=(/ /san-pham/ /san-pham/ghe-cafe/ /san-pham/ghe-cafe/ghe-camping/ /bo-suu-tap/)
cd "$(dirname "$0")/.."

# Exit 0: nothing answers and the port binds. 10: something listens. Anything else (no node,
# a bad port, another bind error): the check did not run, so refuse rather than build.
node -e '
const net = require("node:net");
const port = Number(process.argv[1]);
const broken = (e) => { console.error(`port check failed: ${e.message}`); process.exit(11); };
const c = net.connect(port, "127.0.0.1");
c.once("connect", () => { c.destroy(); process.exit(10); });
c.once("error", (e) => {
  if (e.code !== "ECONNREFUSED") return broken(e);
  const s = net.createServer();
  s.once("error", (e2) => (e2.code === "EADDRINUSE" ? process.exit(10) : broken(e2)));
  s.listen(port, "127.0.0.1", () => s.close(() => process.exit(0)));
});
' "$PORT"
rc=$?
if [ "$rc" = 10 ]; then
  echo "port $PORT already has a listener; refusing to measure a server this script did not start (set LIGHTHOUSE_PORT)"
  exit 2
elif [ "$rc" != 0 ]; then
  echo "cannot check port $PORT (exit $rc); refusing to build or measure"
  exit 2
fi

mkdir -p "$E"
rm -f "$E"/lh_*.json

# Snapshot catalog, no production switches, no POS key: the measured build is the local one.
env -u VERCEL_ENV -u DEPLOY_ENV -u PANCAKE_POS_SHOP_API_KEY -u PANCAKE_POS_BASE_URL \
  CATALOG_SOURCE=snapshot PUBLIC_SITE_URL="$ORIGIN" \
  pnpm build > "$E/lighthouse-build.log" 2>&1 || { echo "build failed: see $E/lighthouse-build.log"; exit 2; }
BUILT_AT=$(date -u +%Y-%m-%dT%H:%M:%S)

TOKEN="$(node -e "console.log(require('node:crypto').randomBytes(12).toString('hex'))")"
STATIC_DIR="$(node --input-type=module -e "import { STATIC_DIR } from './tests/helpers/build-output.mjs'; console.log(STATIC_DIR)")" || { echo "cannot read STATIC_DIR from tests/helpers/build-output.mjs"; exit 2; }
SERVE_STATIC_TOKEN="$TOKEN" node scripts/serve-static.mjs "$STATIC_DIR" "$PORT" > "$E/serve-static.log" 2>&1 &
SERVER=$!
trap 'kill "$SERVER" 2>/dev/null; wait "$SERVER" 2>/dev/null' EXIT
ours=0
for _ in $(seq 1 50); do
  if ! kill -0 "$SERVER" 2>/dev/null; then break; fi
  if curl -s -D - -o /dev/null "$ORIGIN/" | tr -d '\r' | grep -qix "x-serve-static-token: $TOKEN"; then ours=1; break; fi
  sleep 0.1
done
if [ "$ours" != 1 ]; then
  echo "serving: no answer with this run's token on $ORIGIN (see $E/serve-static.log); refusing to measure"
  exit 2
fi
echo "serving: this script's server answers on $ORIGIN (pid $SERVER)"

CHROME_PATH="$(cd .cursor/skills/verify-noithatminhphuc && node -e "console.log(require('playwright').chromium.executablePath())")"
export CHROME_PATH
status=0
for p in "${PAGES[@]}"; do
  out="$E/lh$(echo "$p" | tr / _).json"
  pnpm dlx lighthouse@13.6.0 "$ORIGIN$p" --only-categories=seo --output=json --output-path="$out" \
    --chrome-flags="--headless=new" --quiet || { echo "$p lighthouse exit $?"; status=1; continue; }
  if jq -e --arg o "$ORIGIN" --arg t "$BUILT_AT" '.categories.seo.score == 1 and (.runtimeError|not) and (.finalDisplayedUrl|startswith($o)) and (.fetchTime > $t)' "$out" > /dev/null; then
    echo "$p seo=$(jq .categories.seo.score "$out") lighthouse=$(jq -r .lighthouseVersion "$out")"
  else
    echo "$p seo=$(jq .categories.seo.score "$out") FAILED audits: $(jq -r '[.categories.seo.auditRefs[].id as $i | .audits[$i] | select(.score != null and .score < 1) | .id] | join(",")' "$out")"
    status=1
  fi
done
exit $status
