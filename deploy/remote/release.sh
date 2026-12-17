#!/usr/bin/env bash
# TriumphChi release manager. It runs on the cPanel host; the GitHub Actions
# workflows stream it there over SSH through deploy/invoke-remote.sh:
#
#   ssh deploy-target 'env APP_ROOT=... bash -s -- <command> [argument]' < deploy/remote/release.sh
#
# Commands
#   init                 Create the directory layout. Safe to repeat; never overwrites.
#   deploy <release-id>  Unpack incoming/<release-id>.tar.gz, migrate, switch, publish.
#   rollback [release-id]
#                        Make an older release live again: the one before the live
#                        release, or the release named. Migrations are not reversed.
#   status               Print the live release and the releases on disk.
#
# Settings (environment variables)
#   APP_ROOT          Release root, relative to $HOME or absolute. Required.
#   FRONTEND_DOCROOT  Document root serving the React build, relative to $HOME or
#                     absolute. Required for deploy and rollback.
#   API_DOCROOT       Optional document root of the API host. When set, deploy
#                     makes it a symlink to current/backend/public. A real
#                     directory there is replaced only if it holds nothing but
#                     cPanel placeholders (.well-known, cgi-bin, .htaccess); it
#                     is moved to backups/, never deleted. Leave it unset when
#                     the API domain's document root already points at
#                     current/backend/public.
#   EXPECTED_APP_ENV  APP_ENV that shared/.env must declare. Required for deploy.
#   PHP_BIN           PHP CLI binary. Default: php
#   KEEP_RELEASES     Releases kept on disk. Default: 5, minimum 2.
#   DB_BACKUP         true to dump the database before migrating. Default: false
#   KEEP_DB_BACKUPS   Database dumps kept. Default: 10
#   IMPORT_FROM       For init only: an existing Laravel install whose .env and
#                     storage/ are copied into shared/ (files already there win).
#
# Layout under APP_ROOT
#   shared/.env               Laravel environment. Created by hand; never in git.
#   shared/storage/           Persistent storage: uploads, logs, sessions, caches.
#   releases/<id>/backend/    Laravel release; .env and storage/ link into shared/.
#   releases/<id>/frontend/   React build of the same commit.
#   current -> releases/<id>  The live release. API docroot: current/backend/public
#   incoming/                 Uploaded release archives, removed once unpacked.
#   backups/db/               Pre-migration dumps (0600; contain personal data).
#   backups/htaccess/         Copies of replaced frontend .htaccess files.
#
# The whole program is defined before it runs, so `bash -s` has read all of
# standard input before any command that might read it starts.

set -Eeuo pipefail
umask 022

ID_PATTERN='^[0-9]{8}T[0-9]{6}Z-[0-9a-f]{7,40}$'

log() { echo "==> $*"; }
warn() { echo "::warning::$*"; }
die() {
  echo "::error::$*"
  exit 1
}

abs_path() {
  case "$1" in
    /*) printf '%s\n' "${1%/}" ;;
    *) printf '%s\n' "$HOME/${1%/}" ;;
  esac
}

require_plain_path() {
  case "$2" in
    *..*) die "$1 must not contain '..'." ;;
  esac
}

load_settings() {
  [ -n "${APP_ROOT:-}" ] || die "APP_ROOT is not set."
  require_plain_path APP_ROOT "$APP_ROOT"
  APP_ROOT="$(abs_path "$APP_ROOT")"
  case "$APP_ROOT/" in
    "$HOME/") die "APP_ROOT must be a directory inside the home directory, not the home directory itself." ;;
    */public_html/*) die "APP_ROOT must be outside public_html: it holds .env and database dumps." ;;
  esac
  SHARED="$APP_ROOT/shared"
  RELEASES="$APP_ROOT/releases"
  CURRENT_LINK="$APP_ROOT/current"
  INCOMING="$APP_ROOT/incoming"
  BACKUPS="$APP_ROOT/backups"
  LOCK_DIR="$APP_ROOT/.deploy.lock"
  PHP_BIN="${PHP_BIN:-php}"
  KEEP_RELEASES="${KEEP_RELEASES:-5}"
  KEEP_DB_BACKUPS="${KEEP_DB_BACKUPS:-10}"
  DB_BACKUP="${DB_BACKUP:-false}"
  case "$KEEP_RELEASES" in '' | *[!0-9]*) die "KEEP_RELEASES must be a number." ;; esac
  case "$KEEP_DB_BACKUPS" in '' | *[!0-9]*) die "KEEP_DB_BACKUPS must be a number." ;; esac
  [ "$KEEP_RELEASES" -ge 2 ] || KEEP_RELEASES=2
}

load_docroot() {
  [ -n "${FRONTEND_DOCROOT:-}" ] || die "FRONTEND_DOCROOT is not set."
  require_plain_path FRONTEND_DOCROOT "$FRONTEND_DOCROOT"
  DOCROOT="$(abs_path "$FRONTEND_DOCROOT")"
  case "$DOCROOT/" in
    "$HOME/") die "FRONTEND_DOCROOT must not be the home directory." ;;
    "$APP_ROOT"/*) die "FRONTEND_DOCROOT must not be inside APP_ROOT." ;;
  esac
  API_LINK=""
  if [ -n "${API_DOCROOT:-}" ]; then
    require_plain_path API_DOCROOT "$API_DOCROOT"
    API_LINK="$(abs_path "$API_DOCROOT")"
    case "$API_LINK/" in
      "$HOME/") die "API_DOCROOT must not be the home directory." ;;
      "$APP_ROOT"/*) die "API_DOCROOT must not be inside APP_ROOT." ;;
      "$DOCROOT"/*) die "API_DOCROOT must not be inside FRONTEND_DOCROOT." ;;
    esac
    case "$DOCROOT/" in
      "$API_LINK"/*) die "FRONTEND_DOCROOT must not be inside API_DOCROOT." ;;
    esac
  fi
}

# The API docroot either already points at the live release, or is a fresh
# cPanel folder with nothing that matters in it. Anything else is left alone.
check_api_docroot() {
  [ -n "$API_LINK" ] || return 0
  if [ -L "$API_LINK" ]; then return 0; fi
  [ -e "$API_LINK" ] || return 0
  [ -d "$API_LINK" ] || die "API_DOCROOT ${API_LINK#"$HOME"/} exists and is not a directory."
  local entry name
  for entry in "$API_LINK"/* "$API_LINK"/.[!.]*; do
    [ -e "$entry" ] || continue
    name="${entry##*/}"
    case "$name" in
      .well-known | cgi-bin | .htaccess) ;;
      *) die "API_DOCROOT ${API_LINK#"$HOME"/} holds '$name', so it was left alone. Move its contents away, or point the API domain's document root at ${APP_ROOT#"$HOME"/}/current/backend/public in cPanel and unset DEPLOY_API_DOCROOT." ;;
    esac
  done
}

link_api_docroot() {
  [ -n "$API_LINK" ] || return 0
  local target="$APP_ROOT/current/backend/public" aside
  if [ -L "$API_LINK" ] && [ "$(readlink "$API_LINK")" = "$target" ]; then return 0; fi
  if [ -d "$API_LINK" ] && [ ! -L "$API_LINK" ]; then
    carry_handler_block "$API_LINK/.htaccess" "$target/.htaccess"
    aside="$BACKUPS/docroot-${API_LINK##*/}-$(date -u +%Y%m%dT%H%M%SZ)"
    mv "$API_LINK" "$aside"
    log "Moved the placeholder API docroot to ${aside#"$HOME"/}"
  fi
  mkdir -p "$(dirname "$API_LINK")"
  ln -sfn "$target" "$API_LINK.next"
  mv -Tf "$API_LINK.next" "$API_LINK"
  log "API docroot ${API_LINK#"$HOME"/} now serves ${target#"$HOME"/}"
}

valid_id() { [[ "$1" =~ $ID_PATTERN ]]; }

list_releases() {
  [ -d "$RELEASES" ] || return 0
  local entry name
  for entry in "$RELEASES"/*; do
    [ -d "$entry" ] || continue
    name="${entry##*/}"
    if valid_id "$name"; then printf '%s\n' "$name"; fi
  done | sort
}

current_release() {
  [ -L "$CURRENT_LINK" ] || return 0
  local target
  target="$(readlink "$CURRENT_LINK")"
  printf '%s\n' "${target##*/}"
}

acquire_lock() {
  mkdir -p "$APP_ROOT"
  if ! mkdir "$LOCK_DIR" 2>/dev/null; then
    die "Another deployment holds $LOCK_DIR ($(cat "$LOCK_DIR/owner" 2>/dev/null || echo 'owner unknown')). If none is running, remove that directory and retry."
  fi
  LOCKED=1
  printf '%s %s %s\n' "$COMMAND" "${ARGUMENT:-}" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >"$LOCK_DIR/owner"
}

ensure_layout() {
  mkdir -p "$SHARED" "$RELEASES" "$INCOMING" "$BACKUPS/db" "$BACKUPS/htaccess"
  chmod 700 "$BACKUPS" "$BACKUPS/db"
  local dir
  for dir in app/public app/private framework/cache/data framework/sessions framework/testing framework/views logs; do
    mkdir -p "$SHARED/storage/$dir"
  done
  if [ -e "$CURRENT_LINK" ] && [ ! -L "$CURRENT_LINK" ]; then
    die "$CURRENT_LINK is a real directory. It must be a symlink managed by this script: move it away (a cPanel docroot created before the first deploy makes this directory)."
  fi
}

artisan() {
  (cd "$1/backend" && "$PHP_BIN" artisan "${@:2}" --no-interaction </dev/null)
}

app_config() {
  "$PHP_BIN" "$1/deploy/app-config.php" "$1/backend" "${@:2}" </dev/null
}

# cPanel's MultiPHP Manager writes its PHP version handler into the document
# root's .htaccess. Releases replace that file, so the block is carried over.
handler_block() {
  [ -f "$1" ] || return 0
  awk '/^# php -- BEGIN cPanel-generated handler/{keep=1} keep{print} /^# php -- END cPanel-generated handler/{keep=0}' "$1"
}

carry_handler_block() {
  local block
  block="$(handler_block "$1")"
  [ -n "$block" ] || return 0
  if grep -q '^# php -- BEGIN cPanel-generated handler' "$2" 2>/dev/null; then return 0; fi
  printf '\n%s\n' "$block" >>"$2"
  log "Kept the cPanel PHP handler block from ${1#"$HOME"/}"
}

link_shared() {
  local backend="$1/backend"
  rm -rf "$backend/storage" "$backend/.env" "$backend/public/storage"
  ln -s ../../../shared/storage "$backend/storage"
  ln -s ../../../shared/.env "$backend/.env"
  ln -s ../storage/app/public "$backend/public/storage"
  mkdir -p "$backend/bootstrap/cache"
}

check_environment() {
  local release="$1" app_env app_debug
  app_env="$(app_config "$release" env)" ||
    die "The release could not boot with shared/.env. Fix the configuration on the server and redeploy."
  [ "$app_env" = "$EXPECTED_APP_ENV" ] ||
    die "shared/.env declares APP_ENV=$app_env, but this is the $EXPECTED_APP_ENV deployment. Check DEPLOY_APP_ROOT and shared/.env."
  app_debug="$(app_config "$release" debug)"
  if [ "$app_debug" != "false" ]; then
    if [ "$EXPECTED_APP_ENV" = "production" ]; then
      die "APP_DEBUG must be false in production."
    fi
    warn "APP_DEBUG is on for $EXPECTED_APP_ENV. Error pages on a public host can expose configuration."
  fi
}

backup_database() {
  local release="$1" driver defaults database dump
  driver="$(app_config "$release" db-driver)"
  case "$driver" in
    mysql | mariadb) ;;
    *)
      log "Database backup skipped: the default connection uses '$driver', not MySQL."
      return 0
      ;;
  esac
  command -v mysqldump >/dev/null 2>&1 || die "DB_BACKUP is on but mysqldump is not installed on this host."
  defaults="$(mktemp "$BACKUPS/db/.client.XXXXXX")"
  TEMP_FILES+=("$defaults")
  database="$(app_config "$release" mysql-defaults "$defaults")"
  dump="$BACKUPS/db/$RELEASE_ID.sql.gz"
  log "Backing up database before migrating"
  mysqldump --defaults-extra-file="$defaults" --single-transaction --quick --no-tablespaces \
    --default-character-set=utf8mb4 "$database" </dev/null | gzip -c >"$dump.partial"
  chmod 600 "$dump.partial"
  mv -f "$dump.partial" "$dump"
  rm -f "$defaults"
  log "Database dump: backups/db/$RELEASE_ID.sql.gz ($(du -h "$dump" | cut -f1))"
}

switch_current() {
  ln -sfn "releases/$1" "$APP_ROOT/current.next"
  mv -Tf "$APP_ROOT/current.next" "$CURRENT_LINK"
  log "Live release: $1"
}

# Hashed bundles go first and are never deleted, because open tabs and cached
# HTML can still ask for older chunks. index.html goes last and atomically, so
# it only ever references files that are already in place.
publish_frontend() {
  local source="$RELEASES/$1/frontend" entry name
  [ -f "$source/index.html" ] || die "Release $1 has no frontend build."
  mkdir -p "$DOCROOT"
  if [ -d "$source/assets" ]; then
    mkdir -p "$DOCROOT/assets"
    cp -a "$source/assets/." "$DOCROOT/assets/"
  fi
  for entry in "$source"/* "$source"/.[!.]*; do
    [ -e "$entry" ] || continue
    name="${entry##*/}"
    case "$name" in assets | index.html | .htaccess) continue ;; esac
    cp -a "$entry" "$DOCROOT/"
  done
  if [ -f "$source/.htaccess" ]; then
    cp "$source/.htaccess" "$DOCROOT/.htaccess.next"
    carry_handler_block "$DOCROOT/.htaccess" "$DOCROOT/.htaccess.next"
    if [ -f "$DOCROOT/.htaccess" ] && ! cmp -s "$DOCROOT/.htaccess" "$DOCROOT/.htaccess.next"; then
      cp -p "$DOCROOT/.htaccess" "$BACKUPS/htaccess/frontend-$(date -u +%Y%m%dT%H%M%SZ).htaccess"
    fi
    mv -f "$DOCROOT/.htaccess.next" "$DOCROOT/.htaccess"
  fi
  cp "$source/index.html" "$DOCROOT/.index.html.next"
  mv -f "$DOCROOT/.index.html.next" "$DOCROOT/index.html"
  log "Frontend published from release $1"
}

restart_queue() {
  artisan "$RELEASES/$1" queue:restart >/dev/null || warn "queue:restart failed; queue workers keep the old code until they restart."
}

prune() {
  local live releases count index
  live="$(current_release)"
  mapfile -t releases < <(list_releases)
  count="${#releases[@]}"
  for ((index = 0; index < count - KEEP_RELEASES; index++)); do
    [ "${releases[$index]}" = "$live" ] && continue
    rm -rf "${RELEASES:?}/${releases[$index]}"
    log "Removed old release ${releases[$index]}"
  done
  find "$INCOMING" -maxdepth 1 -type f -name '*.tar.gz*' -mtime +2 -delete 2>/dev/null || true
  find "$BACKUPS/db" -maxdepth 1 -type f -name '*.sql.gz' -printf '%T@ %p\n' 2>/dev/null |
    sort -rn | tail -n "+$((KEEP_DB_BACKUPS + 1))" | cut -d' ' -f2- | xargs -r rm -f
  find "$BACKUPS/htaccess" -maxdepth 1 -type f -mtime +90 -delete 2>/dev/null || true
}

cmd_init() {
  acquire_lock
  ensure_layout
  if [ -n "${IMPORT_FROM:-}" ]; then
    local source
    require_plain_path IMPORT_FROM "$IMPORT_FROM"
    source="$(abs_path "$IMPORT_FROM")"
    [ -f "$source/artisan" ] || die "IMPORT_FROM must point at an existing Laravel install (no artisan in ${source#"$HOME"/})."
    if [ ! -e "$SHARED/.env" ] && [ -f "$source/.env" ]; then
      cp -p "$source/.env" "$SHARED/.env"
      log "Copied .env from ${source#"$HOME"/}"
    fi
    if [ -d "$source/storage" ]; then
      cp -an "$source/storage/." "$SHARED/storage/"
      log "Copied storage/ from ${source#"$HOME"/} (files already in shared/storage were kept)"
    fi
  fi
  if [ -f "$SHARED/.env" ]; then
    chmod 600 "$SHARED/.env"
    log "shared/.env is present."
  else
    warn "Create ${SHARED#"$HOME"/}/.env (chmod 600) before the first deploy."
  fi
  log "Layout ready under ${APP_ROOT#"$HOME"/}"
}

cmd_deploy() {
  RELEASE_ID="${ARGUMENT:-}"
  valid_id "$RELEASE_ID" || die "Invalid release id: '$RELEASE_ID'."
  [ -n "${EXPECTED_APP_ENV:-}" ] || die "EXPECTED_APP_ENV is not set."
  load_docroot
  acquire_lock
  ensure_layout
  [ -f "$SHARED/.env" ] || die "${SHARED#"$HOME"/}/.env is missing. Create it on the server (see docs/deployment.md) and redeploy."

  command -v "$PHP_BIN" >/dev/null 2>&1 || die "PHP binary '$PHP_BIN' was not found on the server. Set DEPLOY_PHP_BIN."

  local archive="$INCOMING/$RELEASE_ID.tar.gz" release
  release="$RELEASES/$RELEASE_ID"
  [ -f "$archive" ] || die "Release archive incoming/$RELEASE_ID.tar.gz was not uploaded."
  [ ! -e "$release" ] || die "Release $RELEASE_ID already exists on the server."
  PREVIOUS_RELEASE="$(current_release)"

  log "Unpacking release $RELEASE_ID"
  UNPACK_DIR="$RELEASES/.$RELEASE_ID.partial"
  rm -rf "$UNPACK_DIR"
  mkdir -p "$UNPACK_DIR"
  tar -xzf "$archive" -C "$UNPACK_DIR" --no-same-owner
  if [ ! -f "$UNPACK_DIR/backend/artisan" ] || [ ! -f "$UNPACK_DIR/frontend/index.html" ] ||
    [ ! -f "$UNPACK_DIR/deploy/app-config.php" ]; then
    die "Release archive $RELEASE_ID is incomplete."
  fi
  mv "$UNPACK_DIR" "$release"
  UNPACK_DIR=""
  CREATED=1
  rm -f "$archive"
  log "Revision $(cat "$release/REVISION" 2>/dev/null || echo unknown); PHP $("$PHP_BIN" -r 'echo PHP_VERSION;' </dev/null)"

  link_shared "$release"
  if [ -n "$PREVIOUS_RELEASE" ]; then
    carry_handler_block "$RELEASES/$PREVIOUS_RELEASE/backend/public/.htaccess" "$release/backend/public/.htaccess"
  fi

  check_environment "$release"
  check_api_docroot
  log "Caching configuration, routes, events and views"
  artisan "$release" optimize
  if [ "$DB_BACKUP" = "true" ]; then backup_database "$release"; fi
  log "Running migrations"
  artisan "$release" migrate --force

  switch_current "$RELEASE_ID"
  SWITCHED=1
  link_api_docroot
  publish_frontend "$RELEASE_ID"
  restart_queue "$RELEASE_ID"
  prune
  DEPLOYED=1
  log "Release $RELEASE_ID is live (previous: ${PREVIOUS_RELEASE:-none})."
}

cmd_rollback() {
  load_docroot
  acquire_lock
  ensure_layout
  local live target="${ARGUMENT:-}" release
  live="$(current_release)"
  [ -n "$live" ] || die "There is no live release to roll back."
  if [ -n "$target" ]; then
    valid_id "$target" || die "Invalid release id: '$target'."
    [ -d "$RELEASES/$target" ] || die "Release $target is not on the server. Run the status command to list releases."
  else
    for release in $(list_releases); do
      [ "$release" = "$live" ] && break
      target="$release"
    done
    [ -n "$target" ] || die "No release older than $live is on the server."
  fi
  [ "$target" != "$live" ] || die "Release $target is already live."
  switch_current "$target"
  publish_frontend "$target"
  restart_queue "$target"
  warn "Rolled back from $live to $target. Database migrations were not reversed."
}

cmd_status() {
  local live release marker
  live="$(current_release)"
  echo "Live release: ${live:-none}"
  echo "Releases on disk (oldest first):"
  for release in $(list_releases); do
    marker=" "
    [ "$release" = "$live" ] && marker="*"
    echo "  $marker $release  $(cat "$RELEASES/$release/REVISION" 2>/dev/null || true)"
  done
  echo "Database dumps:"
  find "$BACKUPS/db" -maxdepth 1 -type f -name '*.sql.gz' -printf '  %f\n' 2>/dev/null | sort || true
}

on_exit() {
  local status=$? restored
  trap - EXIT
  set +e
  if [ "$status" -ne 0 ] && [ "${COMMAND:-}" = "deploy" ] && [ "${DEPLOYED:-0}" != 1 ]; then
    if [ "${SWITCHED:-0}" = 1 ] && [ -n "${PREVIOUS_RELEASE:-}" ]; then
      warn "Deployment failed after the switch; restoring $PREVIOUS_RELEASE."
      # A plain subshell, not a condition, so `set -e` still stops it at the first failure.
      (
        set -e
        switch_current "$PREVIOUS_RELEASE"
        publish_frontend "$PREVIOUS_RELEASE"
      )
      restored=$?
      [ "$restored" -eq 0 ] || echo "::error::Automatic restore failed. Run the Rollback workflow."
    elif [ "${CREATED:-0}" = 1 ] && [ "${SWITCHED:-0}" != 1 ]; then
      rm -rf "${RELEASES:?}/${RELEASE_ID:?}"
      log "Removed the unfinished release $RELEASE_ID; the live release is unchanged."
    fi
  fi
  if [ -n "${UNPACK_DIR:-}" ]; then rm -rf "$UNPACK_DIR"; fi
  if [ "${#TEMP_FILES[@]}" -gt 0 ]; then rm -f "${TEMP_FILES[@]}"; fi
  if [ "${LOCKED:-0}" = 1 ]; then rm -rf "$LOCK_DIR"; fi
  exit "$status"
}

main() {
  exec </dev/null
  COMMAND="${1:-}"
  ARGUMENT="${2:-}"
  TEMP_FILES=()
  trap on_exit EXIT
  cd "$HOME"
  load_settings
  case "$COMMAND" in
    init) cmd_init ;;
    deploy) cmd_deploy ;;
    rollback) cmd_rollback ;;
    status) cmd_status ;;
    *) die "Unknown command '$COMMAND'. Use init, deploy, rollback or status." ;;
  esac
}

main "$@"
