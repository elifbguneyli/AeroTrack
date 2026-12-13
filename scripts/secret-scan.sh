#!/usr/bin/env bash
# Grep-based secret scan (threat model SEC-14). Run from the repo root.
# Scans git-tracked files and web/dist (if present). Exits 1 on any hit.
# --dir <path> scans every file under <path> instead (used only by secret-scan-selftest.sh).
# Fails closed: a missing directory or zero files to scan is an error.
set -u
DIR=''
if [ "${1:-}" = '--dir' ]; then DIR=${2:-}; [ -d "$DIR" ] || { echo "Secret scan FAILED: --dir missing"; exit 1; }; fi
PATTERNS=(
  'AKIA[0-9A-Z]{16}'
  'sb_secret_[A-Za-z0-9_-]{16,}'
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
if [ -n "$DIR" ]; then
  files=$(find "$DIR" -type f)
else
  files=$(git ls-files | grep -vE '^(docs/security/threat-model\.md|scripts/secret-scan\.sh|web/package-lock\.json)$')
  [ -d web/dist ] && files="$files
$(find web/dist -type f)"
fi
[ -n "$(echo "$files" | tr -d '[:space:]')" ] || { echo "Secret scan FAILED: no files to scan"; exit 1; }
for p in "${PATTERNS[@]}"; do
  if echo "$files" | xargs -d '\n' grep -InE -e "$p" 2>/dev/null; then hits=1; fi
done
# Exact-host rule: any *.supabase.co/.com/.net/.in host must be a documented placeholder label.
HOST_OK='^(your-project-ref|project-ref|example|xxxx|your-project)$'
while IFS= read -r m; do
  label=${m%%.[Ss][Uu][Pp][Aa][Bb][Aa][Ss][Ee].*}; label=${label##*[!A-Za-z0-9-]}
  if ! echo "${label,,}" | grep -qE "$HOST_OK"; then echo "Non-placeholder Supabase host: $m"; hits=1; fi
done < <(echo "$files" | xargs -d '\n' grep -IhoiE '[A-Za-z0-9-]+\.supabase\.(co|com|net|in)' 2>/dev/null)
if echo "$files" | xargs -d '\n' grep -InEi -e "$CI_PATTERN" 2>/dev/null; then hits=1; fi
if git ls-files | grep -E '(^|/)\.env' | grep -v '\.env\.example$'; then hits=1; fi
if [ "$hits" -ne 0 ]; then echo "Secret scan FAILED"; exit 1; fi
echo "Secret scan passed"
