#!/usr/bin/env bash
# Read-only check: is this run's instance worth driving?
# Usage: VERIFY_STATE=/path/to/state.env helpers/doctor.sh
#        helpers/doctor.sh /path/to/state.env

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/common.sh"

verify_require_state "${1:-}"

REPORT="${VERIFY_EVIDENCE_DIR:-${VERIFY_EVIDENCE_ROOT}/${VERIFY_RUN_ID}}/doctor.txt"
mkdir -p "$(dirname "$REPORT")"

pass=0
warn=0
fail=0
usable=1

note() { echo "$*" | tee -a "$REPORT"; }
mark_pass() { pass=$((pass + 1)); note "PASS  $*"; }
mark_warn() { warn=$((warn + 1)); note "WARN  $*"; }
mark_fail() { fail=$((fail + 1)); usable=0; note "FAIL  $*"; }

: >"$REPORT"
note "verify-noithatminhphuc doctor"
note "run=${VERIFY_RUN_ID}"
note "url=${VERIFY_BASE_URL}"
note "pid=${VERIFY_DEV_PID}"
note "head=${VERIFY_GIT_HEAD:-unknown}"
note "time=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
note ""

if verify_pid_alive "$VERIFY_DEV_PID"; then
  mark_pass "dev pid ${VERIFY_DEV_PID} is alive"
  cmdline="$(tr '\0' ' ' <"/proc/${VERIFY_DEV_PID}/cmdline" 2>/dev/null || true)"
  note "  cmdline: ${cmdline}"
else
  mark_fail "dev pid ${VERIFY_DEV_PID} is not running"
fi

if verify_pid_owns_port "$VERIFY_DEV_PID" "$VERIFY_PORT"; then
  mark_pass "port ${VERIFY_PORT} is owned by this run (pid ${VERIFY_DEV_PID} or a child)"
else
  holder="$(verify_port_holder_pid "$VERIFY_PORT" || true)"
  mark_fail "port ${VERIFY_PORT} is not owned by pid ${VERIFY_DEV_PID} (holder=${holder:-none}). Refuse to drive a shared or foreign instance."
fi

if verify_pid_alive "${VERIFY_MOCK_PID:-}"; then
  mark_pass "lead mock pid ${VERIFY_MOCK_PID} is alive"
else
  mark_fail "lead mock pid ${VERIFY_MOCK_PID:-unset} is not running"
fi

if curl -fsS --max-time 3 "${VERIFY_MOCK_URL}/health" | grep -q 'verify-lead-mock'; then
  mark_pass "lead mock health endpoint is this run's mock"
else
  mark_fail "lead mock at ${VERIFY_MOCK_URL}/health is missing or is not verify-lead-mock"
fi

home_file="$(mktemp)"
home_code="$(curl -sS -o "$home_file" -w '%{http_code}' --max-time 25 "${VERIFY_BASE_URL}/" || echo '000')"
if [[ "$home_code" == "200" ]] && grep -q 'Minh Phúc' "$home_file"; then
  mark_pass "GET / -> 200 and brand text is present"
else
  mark_fail "GET / is not a usable storefront (status=${home_code}). Homepage must be 200 with 'Minh Phúc'."
fi
rm -f "$home_file"

contact_code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 25 "${VERIFY_BASE_URL}/lien-he" || echo '000')"
if [[ "$contact_code" == "200" ]]; then
  mark_pass "GET /lien-he -> ${contact_code}"
else
  mark_fail "GET /lien-he -> ${contact_code} (contact form cannot be driven)"
fi

# Sanity is hardcoded to project pwmuz9sx / production. Empty dataset is recoverable
# (homepage sections have fallbacks). A thrown fetch that 500s the page is not.
sanity_url="https://pwmuz9sx.api.sanity.io/v2024-01-01/data/query/production?query=%2A%5B_type%3D%3D%22product%22%5D%5B0...0%5D%7B_id%7D"
sanity_file="$(mktemp)"
sanity_code="$(curl -sS -o "$sanity_file" -w '%{http_code}' --max-time 8 "$sanity_url" || echo '000')"
if [[ "$sanity_code" == "200" ]]; then
  if grep -q '"result"' "$sanity_file"; then
    mark_pass "Sanity production dataset is reachable (project pwmuz9sx)"
  else
    mark_warn "Sanity HTTP 200 but unexpected body. Homepage may use fallbacks."
  fi
else
  mark_warn "Sanity probe HTTP ${sanity_code}. Homepage/product pages may 500 or show fallbacks. Treat product/blog CMS content as unverified."
fi
rm -f "$sanity_file"

if [[ -f "${VERIFY_REPO_ROOT}/.env" || -f "${VERIFY_REPO_ROOT}/.env.local" ]]; then
  mark_warn "A local .env file exists. Astro may load it. Drive still rewrites the contact form to the local mock and blocks Formspree/Pancake hosts."
fi

note ""
note "summary pass=${pass} warn=${warn} fail=${fail} usable=${usable}"

if [[ "$usable" -ne 1 ]]; then
  note "UNUSABLE: do not drive this instance. Re-run launch.sh or inspect ${VERIFY_DEV_LOG:-no-dev-log}."
  exit 1
fi

note "USABLE: instance belongs to this run and the storefront answers."
exit 0
