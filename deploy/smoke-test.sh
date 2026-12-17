#!/usr/bin/env bash
# Read-only checks against the public URLs after a deploy or rollback.
#
#   deploy/smoke-test.sh <site-url> <api-url>
#
# The frontend check compares the live site with frontend/dist, so it runs only
# when that build is present (deploys); rollbacks check the API alone.

set -Eeuo pipefail

site="${1:?site url required}"
api="${2:?api url required}"
site="${site%/}"
api="${api%/}"
root="$(git rev-parse --show-toplevel)"
body="$(mktemp)"
trap 'rm -f "$body"' EXIT
failures=0

retry() {
  local attempt=1
  until "$@"; do
    if [ "$attempt" -ge 6 ]; then return 1; fi
    echo "    not yet; retrying in 10s ($attempt/5)"
    attempt=$((attempt + 1))
    sleep 10
  done
}

json_from() {
  local type
  type="$(curl -sS --fail --max-time 20 -H 'Accept: application/json' -o "$body" -w '%{content_type}' "$1")" || return 1
  case "$type" in
    application/json*) ;;
    *)
      echo "    $1 answered with $type instead of JSON"
      return 1
      ;;
  esac
}

api_health() {
  json_from "$api/api/v1/health" && grep -q '"status"[[:space:]]*:[[:space:]]*"ok"' "$body"
}

laravel_up() {
  curl -sS --fail --max-time 20 -o /dev/null "$api/up"
}

frontend_build() {
  (cd "$root/frontend" && node scripts/verify-deployment.mjs "$site")
}

check() {
  local name="$1"
  shift
  echo "==> $name"
  if retry "$@"; then
    echo "    PASS"
  else
    echo "::error::Smoke test failed: $name"
    failures=$((failures + 1))
  fi
}

check "API health ($api/api/v1/health)" api_health
check "Laravel up ($api/up)" laravel_up
check "API routes reach Laravel before any SPA fallback" json_from "$api/api/v1/public/donation-config"

if [ -f "$root/frontend/dist/index.html" ]; then
  check "Live frontend matches this build ($site)" frontend_build
else
  echo "==> Frontend build comparison skipped: no frontend/dist in this job."
fi

if [ "$failures" -gt 0 ]; then
  echo "::error::$failures smoke test(s) failed."
  exit 1
fi
echo "==> All smoke tests passed."
