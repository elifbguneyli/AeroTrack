#!/usr/bin/env bash
# CI rule (D-8, A2-S-07): only two VITE_ names may exist. Usage: check-vite-env.sh [root]; default is the repo root.
set -u
root=${1:-.}
ALLOWED='^VITE_(SUPABASE_URL|SUPABASE_PUBLISHABLE_KEY)$'
targets=()
[ -d "$root/web/src" ] && targets+=("$root/web/src")
[ -d "$root/web/netlify" ] && targets+=("$root/web/netlify")
[ -f "$root/web/vite.config.ts" ] && targets+=("$root/web/vite.config.ts")
for f in "$root"/.env* "$root"/web/.env*; do [ -f "$f" ] && targets+=("$f"); done
bad=0
if [ "${#targets[@]}" -gt 0 ]; then
  while IFS= read -r name; do
    if ! echo "$name" | grep -qE "$ALLOWED"; then echo "Disallowed variable: $name"; bad=1; fi
  done < <(grep -rhoE 'VITE_[A-Za-z0-9_]*' "${targets[@]}" 2>/dev/null | sort -u)
fi
[ "$bad" -ne 0 ] && { echo "VITE_ allow-list check FAILED"; exit 1; }
echo "VITE_ allow-list check passed"
