#!/usr/bin/env bash
# Negative tests for secret-scan.sh and check-vite-env.sh (A2-S-07). Fake strings are assembled at runtime,
# so this file never contains a match. Each bad fixture MUST be rejected; the clean fixture MUST pass.
set -u
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
fail=0
rand() { head -c 64 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }

expect_scan() { # name, expected (fail|pass), content
  local d="$work/$1"; mkdir -p "$d"; printf '%s\n' "$3" > "$d/fixture.txt"
  bash "$here/secret-scan.sh" --dir "$d" >/dev/null 2>&1; local rc=$?
  if { [ "$2" = fail ] && [ $rc -ne 0 ]; } || { [ "$2" = pass ] && [ $rc -eq 0 ]; }; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi
}
expect_vite() { # name, expected, file, content
  local d="$work/v-$1"; mkdir -p "$d/web/src"; printf '%s\n' "$4" > "$d/$3"
  bash "$here/check-vite-env.sh" "$d" >/dev/null 2>&1; local rc=$?
  if { [ "$2" = fail ] && [ $rc -ne 0 ]; } || { [ "$2" = pass ] && [ $rc -eq 0 ]; }; then echo "ok   $1"; else echo "FAIL $1"; fail=1; fi
}

b36=$(rand 36); b24=$(rand 24); b30=$(rand 30)
expect_scan sb-secret      fail "key=sb_secret""_$b24"
expect_scan github-pat     fail "t=gh""p_$b36"
expect_scan github-fine    fail "t=github""_pat_$b30"
expect_scan private-key    fail "-----BEGIN RSA PRIV""ATE KEY-----"
expect_scan service-jwt    fail "e""yJhbGciOiJIUzI1NiJ9.e""yJyb2xlIjoic2VydmljZV9yb2xlIn0.$b30"
expect_scan aws-key        fail "AK""IA$(rand 16 | tr 'a-z' 'A-Z')"
expect_scan project-host   fail "url=https://$(rand 20 | tr 'A-Z' 'a-z').supa""base.co"
expect_scan other-host     fail "url=https://myrealproj.supa""base.co"
expect_scan placeholder-ok pass "url=https://your-project-ref.supa""base.co"
expect_scan upper-host     fail "url=https://myrealproj.SUPA""BASE.CO"
mkdir -p "$work/empty"
bash "$here/secret-scan.sh" --dir "$work/empty" >/dev/null 2>&1 && { echo "FAIL empty-dir"; fail=1; } || echo "ok   empty-dir"
bash "$here/secret-scan.sh" --dir "$work/missing" >/dev/null 2>&1 && { echo "FAIL missing-dir"; fail=1; } || echo "ok   missing-dir"
expect_scan clean          pass "nothing sensitive here"

expect_vite extra-name   fail web/src/a.ts  "const t = import.meta.env.VITE_""GITHUB_TOKEN;"
expect_vite extra-in-env fail .env.example  "VITE_""SECRET_THING=x"
expect_vite two-allowed  pass .env.example  "VITE_SUPABASE_URL=https://your-project-ref.example
VITE_SUPABASE_PUBLISHABLE_KEY=your-key"

[ $fail -eq 0 ] && echo "Self-test passed" || { echo "Self-test FAILED"; exit 1; }
