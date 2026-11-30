#!/usr/bin/env bash
# Stop only processes this verification run started.
# Usage: VERIFY_STATE=/path/to/state.env helpers/cleanup.sh
# Evidence directories are never deleted.

set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/common.sh"

verify_require_state "${1:-}"

echo "verify-noithatminhphuc: cleanup run=${VERIFY_RUN_ID}"

if [[ -n "${VERIFY_DEV_PID:-}" ]]; then
  echo "  stopping astro pid ${VERIFY_DEV_PID}"
  verify_kill_tree "$VERIFY_DEV_PID"
fi

if [[ -n "${VERIFY_MOCK_PID:-}" ]]; then
  echo "  stopping mock pid ${VERIFY_MOCK_PID}"
  verify_kill_tree "$VERIFY_MOCK_PID"
fi

# Confirm we did not leave our port bound by our pid. Do not kill a new holder.
if [[ -n "${VERIFY_PORT:-}" ]]; then
  holder="$(verify_port_holder_pid "$VERIFY_PORT" || true)"
  if [[ -n "$holder" ]] && verify_pid_alive "${VERIFY_DEV_PID:-0}"; then
    echo "  warning: port ${VERIFY_PORT} still held and original pid still alive" >&2
  elif [[ -n "$holder" ]]; then
    echo "  port ${VERIFY_PORT} now held by pid ${holder} (not ours; leaving it)"
  else
    echo "  port ${VERIFY_PORT} is free"
  fi
fi

if [[ -n "${VERIFY_EVIDENCE_DIR:-}" && -d "${VERIFY_EVIDENCE_DIR}" ]]; then
  echo "  evidence kept at ${VERIFY_EVIDENCE_DIR}"
else
  echo "  warning: evidence directory missing after cleanup: ${VERIFY_EVIDENCE_DIR:-unset}" >&2
  exit 1
fi

echo "VERIFY_CLEANED run=${VERIFY_RUN_ID}"
