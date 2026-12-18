#!/usr/bin/env bash
# Builds the release archive that deploy/remote/release.sh installs.
#
#   deploy/package-release.sh <output.tar.gz>
#
# Run from a clean checkout after `npm run build -- --mode <mode>` in frontend/.
# Environment:
#   ENVIRONMENT  staging or production
#   API_URL      public API origin the frontend build must call, e.g. https://api.triumphchi.org
#
# Archive layout:
#   backend/    tracked backend files plus production Composer dependencies
#               (no tests, no .env files, no storage/; the server links those)
#   frontend/   the Vite build
#   deploy/     server-side helpers used during the install
#   REVISION    the commit being released

set -Eeuo pipefail

output="${1:?Usage: deploy/package-release.sh <output.tar.gz>}"
: "${ENVIRONMENT:?ENVIRONMENT is required}"
: "${API_URL:?API_URL is required}"

root="$(git rev-parse --show-toplevel)"
revision="$(git -C "$root" rev-parse HEAD)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
stage="$work/release"
mkdir -p "$stage/frontend" "$stage/deploy"

echo "==> Backend: tracked files at $revision"
git -C "$root" archive --format=tar HEAD backend | tar -x -C "$stage"
rm -rf "$stage/backend/tests" "$stage/backend/storage" "$stage/backend/phpunit.xml"
rm -f "$stage/backend/.env" "$stage/backend/.env".*

echo "==> Backend: production dependencies"
composer install --working-dir="$stage/backend" --no-dev --prefer-dist --no-interaction --no-progress --optimize-autoloader

echo "==> Frontend: build output"
[ -f "$root/frontend/dist/index.html" ] || {
  echo "::error::frontend/dist is missing. Build the frontend before packaging."
  exit 1
}
cp -a "$root/frontend/dist/." "$stage/frontend/"
rm -f "$stage/frontend/stats.html"

# Only the bundles count: source maps embed the original source, including the
# production fallback URL in src/lib/api.ts.
expected_api="${API_URL%/}/api/v1"
if ! grep -rqF --include='*.js' -- "$expected_api" "$stage/frontend/assets"; then
  echo "::error::The frontend build does not call $expected_api. Check frontend/.env.$ENVIRONMENT and the build mode."
  exit 1
fi
if [ "$ENVIRONMENT" != "production" ] && grep -rqF --include='*.js' -- "https://api.triumphchi.org/api/v1" "$stage/frontend/assets"; then
  echo "::error::The $ENVIRONMENT frontend build calls the production API."
  exit 1
fi

if [ "$ENVIRONMENT" = "staging" ]; then
  echo "==> Staging: keep search engines out"
  printf 'User-agent: *\nDisallow: /\n' >"$stage/frontend/robots.txt"
  for htaccess in "$stage/frontend/.htaccess" "$stage/backend/public/.htaccess"; do
    printf '\n# Staging must never be indexed.\n<IfModule mod_headers.c>\n    Header always set X-Robots-Tag "noindex, nofollow"\n</IfModule>\n' >>"$htaccess"
  done
fi

cp "$root/deploy/remote/app-config.php" "$stage/deploy/"
printf '%s\n' "$revision" >"$stage/REVISION"

mkdir -p "$(dirname "$output")"
tar -czf "$output" -C "$stage" --owner=0 --group=0 --numeric-owner .
echo "==> Packaged $(du -h "$output" | cut -f1) release for $ENVIRONMENT at ${revision:0:7}"
