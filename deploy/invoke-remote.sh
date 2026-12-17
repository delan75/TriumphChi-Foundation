#!/usr/bin/env bash
# Runs deploy/remote/release.sh on the deploy host, or uploads a release archive.
#
#   deploy/invoke-remote.sh upload <release-id> <archive.tar.gz>
#   deploy/invoke-remote.sh init | deploy <release-id> | rollback [release-id] | status
#
# Needs the "deploy-target" SSH host that .github/actions/deploy-ssh configures,
# and these environment variables:
#   ENVIRONMENT              staging or production (becomes EXPECTED_APP_ENV)
#   DEPLOY_APP_ROOT          release root on the server, relative to the SSH user's home
#   DEPLOY_FRONTEND_DOCROOT  document root of the site, relative to the SSH user's home
#   DEPLOY_API_DOCROOT       optional document root of the API host, made a symlink
#                            to the live release (see deploy/remote/release.sh)
#   DEPLOY_PHP_BIN           optional, default php
#   DEPLOY_KEEP_RELEASES     optional, default 5
#   DEPLOY_DB_BACKUP         optional, default false

set -Eeuo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${ENVIRONMENT:?ENVIRONMENT is required}"
: "${DEPLOY_APP_ROOT:?DEPLOY_APP_ROOT is not set for this environment. See docs/deployment.md.}"

# Every value is quoted here with printf %q and expanded on purpose before ssh
# sends the command, so the remote shell sees each one as a single word.
q() { printf '%q' "$1"; }

if [ "${1:-}" = "upload" ]; then
  release_id="${2:?release id required}"
  archive="${3:?archive path required}"
  incoming="$DEPLOY_APP_ROOT/incoming"
  # shellcheck disable=SC2029
  ssh deploy-target "mkdir -p $(q "$incoming") && cat > $(q "$incoming/$release_id.tar.gz.part") && mv -f $(q "$incoming/$release_id.tar.gz.part") $(q "$incoming/$release_id.tar.gz")" <"$archive"
  echo "==> Uploaded $(du -h "$archive" | cut -f1) archive for release $release_id"
  exit 0
fi

settings="APP_ROOT=$(q "$DEPLOY_APP_ROOT")"
settings+=" FRONTEND_DOCROOT=$(q "${DEPLOY_FRONTEND_DOCROOT:-}")"
settings+=" API_DOCROOT=$(q "${DEPLOY_API_DOCROOT:-}")"
settings+=" EXPECTED_APP_ENV=$(q "$ENVIRONMENT")"
settings+=" PHP_BIN=$(q "${DEPLOY_PHP_BIN:-php}")"
settings+=" KEEP_RELEASES=$(q "${DEPLOY_KEEP_RELEASES:-5}")"
settings+=" DB_BACKUP=$(q "${DEPLOY_DB_BACKUP:-false}")"

arguments=""
for argument in "$@"; do arguments+=" $(q "$argument")"; done

# shellcheck disable=SC2029
ssh deploy-target "env $settings bash -s --$arguments" <"$here/remote/release.sh"
