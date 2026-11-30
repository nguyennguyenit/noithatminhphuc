#!/usr/bin/env bash
# Shared paths and helpers for verify-noithatminhphuc.
# Source this file; do not execute it.

set -euo pipefail

skill_root() {
  local here
  here="$(cd "$(dirname "${BASH_SOURCE[1]}")" && pwd)"
  cd "$here/.." && pwd
}

VERIFY_SKILL_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERIFY_REPO_ROOT="$(cd "${VERIFY_SKILL_ROOT}/../../.." && pwd)"
VERIFY_HELPERS="${VERIFY_SKILL_ROOT}/helpers"
VERIFY_FEATURES="${VERIFY_SKILL_ROOT}/features"
VERIFY_EVIDENCE_ROOT="${VERIFY_SKILL_ROOT}/evidence"
VERIFY_TMP_ROOT="${VERIFY_TMP_ROOT:-/tmp/verify-noithatminhphuc}"

verify_die() {
  echo "verify-noithatminhphuc: $*" >&2
  exit 1
}

verify_require_state() {
  local state="${VERIFY_STATE:-}"
  if [[ -z "$state" && -n "${1:-}" ]]; then
    state="$1"
  fi
  if [[ -z "$state" ]]; then
    verify_die "VERIFY_STATE is required (path to this run's state.env). Do not guess localhost:4321."
  fi
  if [[ ! -f "$state" ]]; then
    verify_die "state file not found: $state"
  fi
  # shellcheck disable=SC1090
  source "$state"
  [[ -n "${VERIFY_RUN_ID:-}" ]] || verify_die "state missing VERIFY_RUN_ID"
  [[ -n "${VERIFY_BASE_URL:-}" ]] || verify_die "state missing VERIFY_BASE_URL"
  [[ -n "${VERIFY_DEV_PID:-}" ]] || verify_die "state missing VERIFY_DEV_PID"
  [[ -n "${VERIFY_PORT:-}" ]] || verify_die "state missing VERIFY_PORT"
}

verify_pid_alive() {
  local pid="$1"
  [[ -n "$pid" && "$pid" =~ ^[0-9]+$ ]] || return 1
  kill -0 "$pid" 2>/dev/null
}

verify_port_holder_pid() {
  local port="$1"
  local line pid
  if command -v lsof >/dev/null 2>&1; then
    pid="$(lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null | head -n 1 || true)"
    if [[ -n "$pid" ]]; then
      echo "$pid"
      return 0
    fi
  fi
  if command -v ss >/dev/null 2>&1; then
    line="$(ss -lptn "sport = :${port}" 2>/dev/null | tail -n +2 | head -n 1 || true)"
    pid="$(sed -n 's/.*pid=\([0-9]\+\).*/\1/p' <<<"$line" | head -n 1)"
    if [[ -n "$pid" ]]; then
      echo "$pid"
      return 0
    fi
  fi
  return 1
}

verify_pid_owns_port() {
  local expected="$1"
  local port="$2"
  local holder child
  holder="$(verify_port_holder_pid "$port" || true)"
  [[ -n "$holder" ]] || return 1
  if [[ "$holder" == "$expected" ]]; then
    return 0
  fi
  child="$holder"
  while [[ -n "$child" && "$child" != "0" && "$child" != "1" ]]; do
    if [[ "$child" == "$expected" ]]; then
      return 0
    fi
    child="$(ps -o ppid= -p "$child" 2>/dev/null | tr -d ' ' || true)"
  done
  return 1
}

verify_kill_tree() {
  local pid="$1"
  local child
  verify_pid_alive "$pid" || return 0
  while read -r child; do
    [[ -n "$child" ]] || continue
    verify_kill_tree "$child"
  done < <(pgrep -P "$pid" 2>/dev/null || true)
  kill "$pid" 2>/dev/null || true
  sleep 0.2
  if verify_pid_alive "$pid"; then
    kill -KILL "$pid" 2>/dev/null || true
  fi
}

verify_pick_free_port() {
  local preferred="${1:-0}"
  python3 - "$preferred" <<'PY'
import socket, sys
preferred = int(sys.argv[1])
def free(port):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        s.bind(("127.0.0.1", port))
        return True
    except OSError:
        return False
    finally:
        s.close()
if preferred and free(preferred):
    print(preferred)
    raise SystemExit
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
s.bind(("127.0.0.1", 0))
print(s.getsockname()[1])
s.close()
PY
}
