#!/usr/bin/env bash
# Push JalGuard env vars from the local .env to Vercel (prod + preview + dev).
#
#   bash scripts/push-vercel-env.sh [path-to-env-file]
#
# Values are read from the file and piped to `vercel env add` on stdin; they are
# never echoed to the terminal. Requires: vercel CLI, `vercel link` already run.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${1:-$ROOT/.env}"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: env file not found: $ENV_FILE"
  echo "Create it locally (see .env.example / vercel.env.example) — never commit it."
  exit 1
fi

get_value() {
  local key="$1"
  grep -E "^${key}=" "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' || true
}

REQUIRED=(DATABASE_URL SUPABASE_URL SUPABASE_SECRET_KEY SUPABASE_PUBLISHABLE_KEY)

for key in "${REQUIRED[@]}"; do
  value="$(get_value "$key")"
  if [ -z "$value" ]; then
    if [ "$key" = "DATABASE_URL" ]; then
      echo "MISSING DATABASE_URL: your local .env has only SUPABASE_URI (direct, IPv6-only)."
      echo "  Add the Supabase Transaction Pooler URI (port 6543) as DATABASE_URL first:"
      echo "  Dashboard → Connect → Transaction pooler → copy → DATABASE_URL=... in .env"
      exit 1
    fi
    echo "SKIP (missing): $key"
    continue
  fi

  for env_name in production preview development; do
    printf '%s' "$value" | vercel env add "$key" "$env_name" --force >/dev/null
  done
  echo "SET  $key  (production, preview, development)"
done

echo
echo "Done. Verify with: vercel env ls"
echo "Then deploy:      vercel --prod"
