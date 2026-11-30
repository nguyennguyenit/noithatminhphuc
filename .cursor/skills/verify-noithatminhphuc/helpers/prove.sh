#!/usr/bin/env bash
# Run launch -> doctor -> drive mapped features -> cleanup, then confirm evidence survived.
set -euo pipefail
source "$(cd "$(dirname "$0")" && pwd)/common.sh"

STARTED_AT="$(date +%s)"
export VERIFY_RUN_ID="${VERIFY_RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)-prove-$$}"
export VERIFY_EVIDENCE_DIR="${VERIFY_EVIDENCE_DIR:-${VERIFY_EVIDENCE_ROOT}/${VERIFY_RUN_ID}}"
mkdir -p "$VERIFY_EVIDENCE_DIR"

cleanup_on_fail() {
  if [[ -n "${VERIFY_STATE:-}" && -f "${VERIFY_STATE}" ]]; then
    "$VERIFY_HELPERS/cleanup.sh" "$VERIFY_STATE" || true
  fi
}
trap cleanup_on_fail EXIT

launch_out="${VERIFY_EVIDENCE_DIR}/launch.txt"
"$VERIFY_HELPERS/launch.sh" | tee "$launch_out"
VERIFY_STATE="$(awk -F= '/^VERIFY_STATE=/{print $2}' "$launch_out")"
export VERIFY_STATE
[[ -n "$VERIFY_STATE" && -f "$VERIFY_STATE" ]] || verify_die "launch did not print VERIFY_STATE"

set +e
"$VERIFY_HELPERS/doctor.sh" "$VERIFY_STATE"
doctor_code=$?
node "$VERIFY_HELPERS/drive.mjs" --state "$VERIFY_STATE" --feature home-and-nav
home_code=$?
node "$VERIFY_HELPERS/drive.mjs" --state "$VERIFY_STATE" --feature contact-form
contact_code=$?
"$VERIFY_HELPERS/cleanup.sh" "$VERIFY_STATE"
cleanup_code=$?
set -e
trap - EXIT

ENDED_AT="$(date +%s)"
DURATION=$((ENDED_AT - STARTED_AT))

evidence_ok=1
for required in \
  "$VERIFY_EVIDENCE_DIR/launch.txt" \
  "$VERIFY_EVIDENCE_DIR/doctor.txt" \
  "$VERIFY_EVIDENCE_DIR/home-and-nav/result.json" \
  "$VERIFY_EVIDENCE_DIR/contact-form/result.json"
do
  if [[ ! -f "$required" ]]; then
    echo "MISSING evidence: $required" >&2
    evidence_ok=0
  fi
done

loop_passed=1
[[ "$doctor_code" -eq 0 ]] || loop_passed=0
[[ "$cleanup_code" -eq 0 ]] || loop_passed=0
[[ "$evidence_ok" -eq 1 ]] || loop_passed=0

cat >"${VERIFY_EVIDENCE_DIR}/prove-summary.txt" <<EOF
VERIFY_PROVE_SUMMARY
run=${VERIFY_RUN_ID}
state=${VERIFY_STATE}
head=$(git -C "$VERIFY_REPO_ROOT" rev-parse HEAD)
duration_s=${DURATION}
launch=0
doctor=${doctor_code}
drive_home_and_nav=${home_code}
drive_contact_form=${contact_code}
cleanup=${cleanup_code}
evidence_survived=${evidence_ok}
skill_loop_ok=${loop_passed}
feature_home_and_nav_ok=$([[ "$home_code" -eq 0 ]] && echo 1 || echo 0)
feature_contact_form_ok=$([[ "$contact_code" -eq 0 ]] && echo 1 || echo 0)
EOF

echo
cat "${VERIFY_EVIDENCE_DIR}/prove-summary.txt"

if [[ "$loop_passed" -ne 1 ]]; then
  exit 1
fi
# Feature assertion failures are real product bugs, not a broken skill loop.
# prove.sh exits 0 when launch/doctor/drive/cleanup/evidence all ran and evidence survived.
exit 0
