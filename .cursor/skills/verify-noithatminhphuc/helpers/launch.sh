#!/usr/bin/env bash
# Start an isolated Astro dev server + local lead mock for this verification run.
# Prints VERIFY_READY and the state file path on success.

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/common.sh"

cd "$VERIFY_REPO_ROOT"

VERIFY_RUN_ID="${VERIFY_RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)-$$}"
RUN_DIR="${VERIFY_TMP_ROOT}/${VERIFY_RUN_ID}"
EVIDENCE_DIR="${VERIFY_EVIDENCE_DIR:-${VERIFY_EVIDENCE_ROOT}/${VERIFY_RUN_ID}}"
mkdir -p "$RUN_DIR" "$EVIDENCE_DIR"

PREFERRED_PORT="${VERIFY_PORT:-4321}"
if [[ -n "$(verify_port_holder_pid "$PREFERRED_PORT" || true)" ]]; then
  echo "verify-noithatminhphuc: port ${PREFERRED_PORT} is already in use; picking a free port so this run stays isolated." >&2
  PREFERRED_PORT=0
fi
VERIFY_PORT="$(verify_pick_free_port "$PREFERRED_PORT")"
VERIFY_MOCK_PORT="$(verify_pick_free_port 0)"
VERIFY_BASE_URL="http://127.0.0.1:${VERIFY_PORT}"
VERIFY_MOCK_URL="http://127.0.0.1:${VERIFY_MOCK_PORT}"
VERIFY_DEV_LOG="${RUN_DIR}/astro-dev.txt"
VERIFY_MOCK_LOG="${EVIDENCE_DIR}/mock-leads.jsonl"
VERIFY_MOCK_OUT="${RUN_DIR}/mock-leads.txt"
STATE_FILE="${RUN_DIR}/state.env"

# Placeholders only. Do not read, copy, or print real secrets.
# Sanity IDs are already public in astro.config.mjs / src/lib/sanity.ts.
# FORMSPREE_ENDPOINT is unused by src/pages/lien-he.astro (hardcoded Formspree URL).
export PUBLIC_SITE_URL="${VERIFY_BASE_URL}"
export PUBLIC_SANITY_PROJECT_ID="${PUBLIC_SANITY_PROJECT_ID:-pwmuz9sx}"
export PUBLIC_SANITY_DATASET="${PUBLIC_SANITY_DATASET:-production}"
export PUBLIC_SANITY_API_VERSION="${PUBLIC_SANITY_API_VERSION:-2024-01-01}"
export FORMSPREE_ENDPOINT="${VERIFY_MOCK_URL}/leads"
unset SANITY_TOKEN SANITY_API_TOKEN FORMSPREE_API_KEY PANCAKE_API_KEY PANCAKE_TOKEN 2>/dev/null || true

if [[ ! -d "$VERIFY_REPO_ROOT/node_modules" ]]; then
  echo "verify-noithatminhphuc: installing storefront dependencies with pnpm..."
  pnpm install --frozen-lockfile
fi

if [[ ! -d "$VERIFY_HELPERS/node_modules" ]]; then
  echo "verify-noithatminhphuc: installing verification helper dependencies..."
  (cd "$VERIFY_HELPERS" && pnpm install)
fi

VERIFY_MOCK_PORT="$VERIFY_MOCK_PORT" VERIFY_MOCK_LOG="$VERIFY_MOCK_LOG" \
  nohup node "$VERIFY_HELPERS/mock-leads.mjs" >"$VERIFY_MOCK_OUT" 2>&1 &
VERIFY_MOCK_PID=$!

for _ in $(seq 1 50); do
  if grep -q 'VERIFY_MOCK_READY' "$VERIFY_MOCK_OUT" 2>/dev/null; then
    break
  fi
  sleep 0.1
done
grep -q 'VERIFY_MOCK_READY' "$VERIFY_MOCK_OUT" || {
  verify_kill_tree "$VERIFY_MOCK_PID"
  verify_die "lead mock did not become ready. See ${VERIFY_MOCK_OUT}"
}

# Bind only to loopback. Isolated port. Never attach to an existing server.
# Use `pnpm exec astro` so flags are not swallowed by an extra `--` from `pnpm run`.
nohup pnpm exec astro dev --host 127.0.0.1 --port "$VERIFY_PORT" --strictPort \
  >"$VERIFY_DEV_LOG" 2>&1 &
VERIFY_DEV_PID=$!

ready=0
deadline=$((SECONDS + 180))
while (( SECONDS < deadline )); do
  if ! verify_pid_alive "$VERIFY_DEV_PID"; then
    verify_kill_tree "$VERIFY_MOCK_PID"
    verify_die "Astro process ${VERIFY_DEV_PID} exited during startup. See ${VERIFY_DEV_LOG}"
  fi
  # Homepage Sanity fetches commonly take 2-8s; a 2s curl timeout false-fails a live server.
  if curl -fsS --max-time 20 "${VERIFY_BASE_URL}/" -o "${RUN_DIR}/ready-home.html" 2>/dev/null; then
    if grep -q 'Minh Phúc' "${RUN_DIR}/ready-home.html"; then
      ready=1
      break
    fi
  fi
  sleep 2
done

if [[ "$ready" -ne 1 ]]; then
  verify_kill_tree "$VERIFY_DEV_PID"
  verify_kill_tree "$VERIFY_MOCK_PID"
  verify_die "Astro did not become usable on ${VERIFY_BASE_URL} within 180s (HTTP 200 with brand text). See ${VERIFY_DEV_LOG}"
fi

cat >"$STATE_FILE" <<EOF
VERIFY_RUN_ID=${VERIFY_RUN_ID}
VERIFY_REPO_ROOT=${VERIFY_REPO_ROOT}
VERIFY_SKILL_ROOT=${VERIFY_SKILL_ROOT}
VERIFY_PORT=${VERIFY_PORT}
VERIFY_BASE_URL=${VERIFY_BASE_URL}
VERIFY_DEV_PID=${VERIFY_DEV_PID}
VERIFY_DEV_LOG=${VERIFY_DEV_LOG}
VERIFY_MOCK_PID=${VERIFY_MOCK_PID}
VERIFY_MOCK_PORT=${VERIFY_MOCK_PORT}
VERIFY_MOCK_URL=${VERIFY_MOCK_URL}
VERIFY_MOCK_LOG=${VERIFY_MOCK_LOG}
VERIFY_EVIDENCE_DIR=${EVIDENCE_DIR}
VERIFY_STARTED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
VERIFY_GIT_HEAD=$(git -C "$VERIFY_REPO_ROOT" rev-parse HEAD)
EOF

cp "$VERIFY_DEV_LOG" "${EVIDENCE_DIR}/astro-dev-ready.txt" 2>/dev/null || true

{
  echo "VERIFY_READY url=${VERIFY_BASE_URL} pid=${VERIFY_DEV_PID} mock=${VERIFY_MOCK_URL} run=${VERIFY_RUN_ID}"
  echo "VERIFY_STATE=${STATE_FILE}"
  echo "VERIFY_EVIDENCE_DIR=${EVIDENCE_DIR}"
} | tee "${RUN_DIR}/ready.txt"
