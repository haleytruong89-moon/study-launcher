#!/usr/bin/env bash
# End-to-end test of the ALE importer on a SYNTHETIC mini pack (no real content), against the
# throwaway database that scripts/test-db.sh has just built. Checks: first run inserts, exact replay
# is a no-op, a changed row is rejected and rolls the whole batch back, the importer refuses to write
# its plan inside the repository. Needs python3 and the standard PG* env vars. Never touches Supabase.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="${TEST_DB_NAME:-study_launcher_test}"
FAMILY="10000000-0000-0000-0000-0000000000f1"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -d "$DB")

"${PSQL[@]}" -c "insert into public.families (id, name) values ('${FAMILY}', 'ALE import test') on conflict do nothing"
python3 -I scripts/ale-import/make_fixture_pack.py "$work/pack"

if python3 -I scripts/ale-import/ale_import.py --pack "$work/pack" --family "$FAMILY" --out ./ale-plan-test --skip-manifest >/dev/null 2>&1; then
  echo "FAIL: importer wrote a plan inside the repository" >&2; exit 1
fi
rm -rf ./ale-plan-test
echo "ok: importer refuses to write a plan inside the repository"

python3 -I scripts/ale-import/ale_import.py --pack "$work/pack" --family "$FAMILY" --out "$work/plan" --skip-manifest >/dev/null
key="$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["batch_key"])' "$work/plan/plan.json")"
lock="$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["source_lock_sha256"])' "$work/plan/plan.json")"
apply() { # $1 batch key, $2 plan file
  PGOPTIONS="-c client_min_messages=notice" "${PSQL[@]}" -v family="$FAMILY" -v batch_key="$1" -v lock_sha="$lock" \
    -f scripts/ale-import/apply.sql <"$2" 2>&1
}
count() { "${PSQL[@]}" -At -c "select count(*) from ale.$1 where family_id = '${FAMILY}'"; }

out="$(apply "$key" "$work/plan/plan.jsonl")"
grep -q "ALE IMPORT OK: batch ${key} (new)" <<<"$out" || { echo "$out"; echo "FAIL: first import" >&2; exit 1; }
[ "$(count question_versions)" = 2 ] && [ "$(count rubric_criteria)" = 3 ] && [ "$(count form_items)" = 2 ] \
  || { echo "FAIL: unexpected row counts after first import" >&2; exit 1; }
echo "ok: first import inserts the synthetic catalog (2 questions, 3 criteria, 1 form)"

out="$(apply "$key" "$work/plan/plan.jsonl")"
grep -q "(replay, no-op), 0 new rows" <<<"$out" || { echo "$out"; echo "FAIL: replay was not a no-op" >&2; exit 1; }
echo "ok: exact replay is a no-op"

python3 -I - "$work/plan/plan.jsonl" "$work/tampered.jsonl" <<'EOF'
import json, sys
done = False
with open(sys.argv[1], encoding="utf-8") as src, open(sys.argv[2], "w", encoding="utf-8") as dst:
    for line in src:
        o = json.loads(line)
        if not done and o["t"] == "rubric_criteria":
            o["r"]["max_score"] = 99
            done = True
        dst.write(json.dumps(o, ensure_ascii=False) + "\n")
EOF
batches_before="$(count import_batches)"
if out="$(apply "$(printf 'e%.0s' {1..64})" "$work/tampered.jsonl")"; then
  echo "$out"; echo "FAIL: a changed row was accepted" >&2; exit 1
fi
grep -q "ALE IMPORT CONFLICT" <<<"$out" || { echo "$out"; echo "FAIL: no conflict message" >&2; exit 1; }
[ "$(count import_batches)" = "$batches_before" ] || { echo "FAIL: conflict left a batch behind" >&2; exit 1; }
echo "ok: same key with different content is rejected and nothing is kept"

[ "$("${PSQL[@]}" -At -c "select count(*) from ale.question_versions where family_id = '${FAMILY}' and catalog_status <> 'review'")" = 0 ] \
  || { echo "FAIL: imported content is not all Review" >&2; exit 1; }
echo "ok: everything arrives as Review (nothing published)"
echo "ALE IMPORT TEST OK"
