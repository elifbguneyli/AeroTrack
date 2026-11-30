#!/usr/bin/env bash
# Grep-based secret scan (threat model SEC-14). Run from the repo root.
# Scans git-tracked files and web/dist (if present). Exits 1 on any hit.
set -u
PATTERNS=(
  'AKIA[0-9A-Z]{16}'
  'gh[pousr]_[A-Za-z0-9]{36}'
  'github_pat_[A-Za-z0-9_]{22,}'
  'sk-[A-Za-z0-9_-]{20,}'
  'xox[abprs]-[A-Za-z0-9-]{10,}'
  'AIza[0-9A-Za-z_-]{35}'
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'
  'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}'
  '[a-z0-9]{20}\.supabase\.co'
)
CI_PATTERN='(api[_-]?key|secret|token|passw(or)?d)["'"'"']?\s*[:=]\s*["'"'"'][^"'"'"']{8,}'
hits=0
files=$(git ls-files | grep -vE '^(docs/security/threat-model\.md|scripts/secret-scan\.sh|web/package-lock\.json)$')
[ -d web/dist ] && files="$files
$(find web/dist -type f)"
for p in "${PATTERNS[@]}"; do
  if echo "$files" | xargs -d '\n' grep -InE -e "$p" 2>/dev/null; then hits=1; fi
done
if echo "$files" | xargs -d '\n' grep -InEi -e "$CI_PATTERN" 2>/dev/null; then hits=1; fi
if git ls-files | grep -E '(^|/)\.env' | grep -v '\.env\.example$'; then hits=1; fi
if [ "$hits" -ne 0 ]; then echo "Secret scan FAILED"; exit 1; fi
echo "Secret scan passed"
