#!/usr/bin/env bash
# Lighthouse SEO score of the static pages, measured locally (plan phase 05).
#   scripts/lighthouse-seo.sh <evidence-dir>
# Builds with PUBLIC_SITE_URL on the loopback origin (canonicals on the measured host), serves
# .vercel/output/static on 127.0.0.1:4380, runs lighthouse@13.6.0 per page and checks score == 1.
# Rebuild with the default site afterwards before `pnpm test:dist`. A local score is not the live
# score; measure live after deploy with the same lighthouse command.
set -u
E="${1:?usage: scripts/lighthouse-seo.sh <evidence-dir>}"
PORT=4380
ORIGIN="http://127.0.0.1:$PORT"
PAGES=(/ /san-pham/ /san-pham/ghe-cafe/ /san-pham/ghe-cafe/ghe-camping/ /bo-suu-tap/)
cd "$(dirname "$0")/.."
mkdir -p "$E"
rm -f "$E"/lh_*.json

PUBLIC_SITE_URL="$ORIGIN" env -u PANCAKE_POS_SHOP_API_KEY pnpm build > "$E/lighthouse-build.log" 2>&1 || { echo "build failed: see $E/lighthouse-build.log"; exit 2; }
BUILT_AT=$(date -u +%Y-%m-%dT%H:%M:%S)

node scripts/serve-static.mjs .vercel/output/static "$PORT" > "$E/serve-static.log" 2>&1 &
SERVER=$!
trap 'kill "$SERVER" 2>/dev/null; wait "$SERVER" 2>/dev/null' EXIT
for _ in $(seq 1 50); do curl -sf -o /dev/null "$ORIGIN/" && break; sleep 0.1; done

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
