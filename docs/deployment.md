# Deployment

Pushes to `dev` deploy to staging. Pushes to `main` deploy to production. Both environments run on the same cPanel server (Namecheap shared hosting, LiteSpeed, PHP 8.3), reached over SSH from GitHub Actions.

| Branch | Environment | Site | API |
|---|---|---|---|
| `dev` | `staging` | https://staging.triumphchi.org | https://apistaging.triumphchi.org |
| `main` | `production` | https://triumphchi.org | https://api.triumphchi.org |

## How a change reaches production

1. Branch from `dev` and open a pull request against `dev`. Backend CI (`backend-tests`), Frontend CI (`Frontend Tests`) and CodeQL run on the pull request.
2. Merging into `dev` starts the [Deploy workflow](../.github/workflows/deploy.yml), which releases to staging.
3. Open a release pull request from `dev` into `main`. The `release-source` check ([Release Guard](../.github/workflows/release-guard.yml)) fails for any other source branch, including a fork's branch named `dev`. Only repository admins can merge into `main` (the `protect-main` ruleset).
4. Merging into `main` starts the Deploy workflow again, which releases to production.

Nothing is deployed from feature branches or pull requests. Pull requests from forks run CI without access to any deployment secret.

## What the Deploy workflow does

```text
Resolve target ─┬─ Backend CI  ─┬─ Build release ── Deploy
                └─ Frontend CI ─┘
```

1. **Resolve target** maps `dev` to staging and `main` to production. Any other ref stops the run.
2. **Backend CI and Frontend CI** run again on the pushed commit, through the same reusable workflows pull requests use.
3. **Build release** builds the frontend in the environment's Vite mode (`.env.staging` or `.env.production`), installs production Composer dependencies on PHP 8.3, and packages one archive with [deploy/package-release.sh](../deploy/package-release.sh). It fails if the bundles do not call the environment's API, or if a staging build calls the production API. Staging builds get a `Disallow: /` robots.txt and an `X-Robots-Tag: noindex` header.
4. **Deploy** runs in the GitHub environment of the same name, which holds the SSH secrets. It uploads the archive and runs [deploy/remote/release.sh](../deploy/remote/release.sh) on the server, which:
   1. takes a lock, so only one deployment runs at a time;
   2. unpacks the release and links `shared/.env` and `shared/storage` into it;
   3. boots the release with that `.env` and stops unless `APP_ENV` matches the environment, and in production unless `APP_DEBUG` is false;
   4. runs `php artisan optimize`;
   5. dumps the database (production by default);
   6. runs `php artisan migrate --force`;
   7. switches the `current` symlink to the new release;
   8. publishes the frontend: new hashed bundles first (old ones stay for open tabs), then the other public files and `.htaccess`, then `index.html`;
   9. restarts queue workers and prunes old releases.

   If any step fails before the switch, the new release is deleted and the live site is unchanged. If a step fails after the switch, the previous release is restored.
5. **Smoke tests** ([deploy/smoke-test.sh](../deploy/smoke-test.sh)) check `/api/v1/health`, `/up` and `/api/v1/public/donation-config` (which must return JSON, not the SPA shell), then run `npm run verify:deployment` against the live site. If they fail, the workflow rolls back to the previous release.

Runs for one environment queue behind each other. A newer queued run replaces an older queued one, so a release never overtakes a later commit.

## Server layout

Each environment has its own release root (`APP_ROOT`) in the cPanel home directory, outside every document root:

```text
~/triumphchi_app/staging/              APP_ROOT
  shared/.env                          Laravel environment, written by hand (chmod 600)
  shared/storage/                      uploads, logs, sessions; kept across releases
  releases/20261217T101500Z-1a2b3c4/   one directory per release
    backend/                           .env and storage/ link into shared/
    frontend/                          the Vite build of the same commit
  current -> releases/<id>             the live release
  backups/db/                          pre-migration dumps (0600)
  backups/htaccess/                    replaced frontend .htaccess files

~/staging_TriumphChi_public_html/      frontend docroot; the deploy copies the build here
~/stagingApiTriumphChi -> ~/triumphchi_app/staging/current/backend/public
                                       API docroot; the first deploy makes it this symlink
```

The release script refuses an `APP_ROOT` inside `public_html`, a frontend docroot inside `APP_ROOT`, and paths containing `..`.

## One-time setup

Staging's subdomains, document roots and certificates exist. The rest of this section is still to do. Steps marked *admin* need repository admin rights.

### 1. Deploy key and host key

Create a key pair for GitHub Actions on your own machine. It never needs a passphrase, and its private half only goes into GitHub secrets:

```bash
ssh-keygen -t ed25519 -C "github-actions-deploy" -f triumphchi-deploy -N ""
```

In cPanel, open **SSH Access → Manage SSH Keys → Import Key**, paste `triumphchi-deploy.pub`, then **Authorize** it. Namecheap serves SSH on port 21098.

Record the server's host key, then verify it before trusting it. Compare the fingerprint with the one shown when you first connect from a trusted network, or with `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` run in cPanel's Terminal:

```bash
ssh-keyscan -p 21098 <server-host> > known_hosts.txt
ssh-keygen -lf known_hosts.txt
```

### 2. Release root and `.env` (per environment)

Create the layout from any machine that has the deploy key:

```bash
ssh -p 21098 -i triumphchi-deploy <cpanel-user>@<server-host> \
  'env APP_ROOT=triumphchi_app/staging bash -s -- init' < deploy/remote/release.sh
```

Create the staging database and user in **MySQL Databases**, grant the user all privileges on that database, then write `~/triumphchi_app/staging/shared/.env` (chmod 600). Start from `backend/.env.example`. These values differ from production:

| Key | Staging value | Why |
|---|---|---|
| `APP_ENV` | `staging` | The deploy refuses a release whose `.env` declares another environment. |
| `APP_DEBUG` | `false` | Error pages on a public host can expose configuration. |
| `APP_KEY` | a new key: `php -r "echo 'base64:'.base64_encode(random_bytes(32)).PHP_EOL;"` | Never reuse production's key. |
| `APP_URL` | `https://apistaging.triumphchi.org` | |
| `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS` | `https://staging.triumphchi.org` | |
| `SANCTUM_STATEFUL_DOMAINS` | `staging.triumphchi.org` | |
| `AUTH_COOKIE_NAME` | `triumphchi_staging_access_token` | See [Auth cookie isolation](#auth-cookie-isolation). |
| `AUTH_COOKIE_DOMAIN` | `apistaging.triumphchi.org` | See [Auth cookie isolation](#auth-cookie-isolation). |
| `DB_*` | the staging database | Never point staging at production data. |
| `MAIL_MAILER` | `log`, or a test inbox | Staging must not email donors, guardians or applicants. |
| `MOMO_COLLECTIONS_*`, `PAYPAL_*` | sandbox credentials and URLs | |
| OAuth | register `https://apistaging.triumphchi.org/api/v1/auth/{google,facebook}/callback` with each provider | |

Staging holds synthetic data only. Seed it once after the first deploy with `php artisan db:seed --force` in `current/backend`. Never copy production records to staging: they include children's identities and documents.

#### Auth cookie isolation

The backend scopes its HttpOnly auth cookie to the common parent of the API and frontend hosts. With no override, both environments get `.triumphchi.org` and the same cookie name, so a browser that uses both would send production tokens to staging, and staging logins would replace production ones. Set:

- staging: `AUTH_COOKIE_NAME=triumphchi_staging_access_token` and `AUTH_COOKIE_DOMAIN=apistaging.triumphchi.org`
- production: `AUTH_COOKIE_DOMAIN=api.triumphchi.org`

The frontend never reads this cookie, so scoping it to the API host loses nothing. Logout revokes the token on the server, so cookies set before the change stop working.

### 3. Cron jobs (per environment)

In **Cron Jobs**, run the scheduler and drain the database queue every minute. MoMo callbacks are processed on the queue, so without a worker they are never applied. Point both jobs at `current` so they follow releases, and use the same PHP binary as `DEPLOY_PHP_BIN`:

```text
* * * * * cd ~/triumphchi_app/staging/current/backend && php artisan schedule:run >> /dev/null 2>&1
* * * * * cd ~/triumphchi_app/staging/current/backend && php artisan queue:work --stop-when-empty --max-time=50 --tries=3 >> /dev/null 2>&1
```

Check that `php -v` over SSH reports 8.3. If the command-line default differs, set `DEPLOY_PHP_BIN` to the 8.3 binary (on CloudLinux, typically `/opt/alt/php83/usr/bin/php`) and use it in the cron lines.

### 4. GitHub environments, secrets and variables (*admin*)

Create both environments, each limited to its own branch, with a required reviewer on production:

```bash
REPO=delan75/TriumphChi-Foundation

gh api -X PUT repos/$REPO/environments/staging --input - <<'JSON'
{ "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true } }
JSON
gh api -X POST repos/$REPO/environments/staging/deployment-branch-policies -f name=dev -f type=branch

gh api -X PUT repos/$REPO/environments/production --input - <<'JSON'
{
  "deployment_branch_policy": { "protected_branches": false, "custom_branch_policies": true },
  "reviewers": [{ "type": "User", "id": 129685972 }],
  "prevent_self_review": false
}
JSON
gh api -X POST repos/$REPO/environments/production/deployment-branch-policies -f name=main -f type=branch
```

User 129685972 is `delan75`. The reviewer gate means each production deploy, and each production rollback, waits for that approval in the Actions run. Without it, anyone with write access could run the Rollback workflow against production. `prevent_self_review` stays false because the admin who merges a release is also its reviewer. Leave out `reviewers` if merging into `main` is gate enough.

Then set the secrets and variables of each environment. Host, user and host key are secrets rather than variables because run logs are public in a public repository, and GitHub masks secret values in them.

| Name | Kind | Staging | Production |
|---|---|---|---|
| `DEPLOY_SSH_PRIVATE_KEY` | secret | contents of `triumphchi-deploy` | same, or a second key |
| `DEPLOY_SSH_HOST` | secret | server host name | same |
| `DEPLOY_SSH_USER` | secret | cPanel user | same |
| `DEPLOY_SSH_KNOWN_HOSTS` | secret | contents of `known_hosts.txt` | same |
| `DEPLOY_SSH_PORT` | variable | `21098` (the default) | `21098` |
| `DEPLOY_APP_ROOT` | variable | `triumphchi_app/staging` | `triumphchi_app/production` |
| `DEPLOY_FRONTEND_DOCROOT` | variable | `staging_TriumphChi_public_html` | the triumphchi.org docroot, e.g. `public_html` |
| `DEPLOY_API_DOCROOT` | variable | `stagingApiTriumphChi` | unset until the [cutover](#production-cutover) |
| `DEPLOY_PHP_BIN` | variable | optional, default `php` | optional |
| `DEPLOY_KEEP_RELEASES` | variable | optional, default `5` | optional |
| `DEPLOY_DB_BACKUP` | variable | optional, default `false` | optional, default `true` |

```bash
gh secret set DEPLOY_SSH_PRIVATE_KEY --env staging < triumphchi-deploy
gh secret set DEPLOY_SSH_KNOWN_HOSTS --env staging < known_hosts.txt
gh secret set DEPLOY_SSH_HOST --env staging
gh secret set DEPLOY_SSH_USER --env staging
gh variable set DEPLOY_APP_ROOT --env staging --body triumphchi_app/staging
gh variable set DEPLOY_FRONTEND_DOCROOT --env staging --body staging_TriumphChi_public_html
gh variable set DEPLOY_API_DOCROOT --env staging --body stagingApiTriumphChi
```

Optional repository variables `VITE_PUBLIC_CONTACT_EMAIL`, `VITE_PUBLIC_CONTACT_PHONE_DISPLAY`, `VITE_PUBLIC_CONTACT_PHONE_TEL`, `VITE_PUBLIC_CONTACT_LOCATION_EN`/`_FR` and `VITE_PUBLIC_CONTACT_RESPONSE_TIME_EN`/`_FR` set the public contact details baked into both builds. Unset ones keep the defaults in `frontend/src/lib/publicContact.ts`.

Delete the local copy of the private key once it is stored in GitHub.

### 5. Repository rules and Actions settings (*admin*)

Apply the rulesets in [.github/rulesets](../.github/rulesets) (see [Branch Protection](branch-protection.md)):

```bash
gh api -X POST repos/$REPO/rulesets --input .github/rulesets/dev.json
gh api -X POST repos/$REPO/rulesets --input .github/rulesets/main-release-gates.json
```

In **Settings → Actions → General**:

- Fork pull request workflows: require approval for all external contributors.
- Workflow permissions: read repository contents only, and do not allow GitHub Actions to create or approve pull requests.

## Production cutover

Production currently runs from an install deployed by hand. Do the first pipeline deploy deliberately:

1. In cPanel **Domains**, note the document roots of `triumphchi.org` and `api.triumphchi.org`, and where the live Laravel install lives.
2. Back up the database, the live install and its `.htaccess` files.
3. Compare the live `.htaccess` files with [frontend/public/.htaccess](../frontend/public/.htaccess) and [backend/public/.htaccess](../backend/public/.htaccess). The pipeline replaces them, so move any rule still needed (HTTPS redirect, headers) into the repository first. The cPanel PHP handler block is carried over automatically.
4. Run `init` for production with `IMPORT_FROM` set to the live Laravel directory. It copies `.env` and `storage/` into `shared/` and never overwrites files already there:

   ```bash
   ssh -p 21098 -i triumphchi-deploy <cpanel-user>@<server-host> \
     'env APP_ROOT=triumphchi_app/production IMPORT_FROM=<live-laravel-dir> bash -s -- init' < deploy/remote/release.sh
   ```

5. Add `AUTH_COOKIE_DOMAIN=api.triumphchi.org` to `shared/.env`, and check that `APP_ENV=production` and `APP_DEBUG=false`.
6. Set the production variables, leaving `DEPLOY_API_DOCROOT` unset, and merge a release pull request. The deploy dumps the database, migrates and publishes the frontend. The old install keeps serving the API for now.
7. Point `api.triumphchi.org` at `triumphchi_app/production/current/backend/public` in **Domains**. To keep the existing docroot folder instead, move its contents away and set `DEPLOY_API_DOCROOT`. Then run `init` with `IMPORT_FROM` once more to copy uploads that arrived in the meantime.
8. Move the cron jobs to `triumphchi_app/production/current/backend`.
9. Run the Deploy workflow on `main` (**Run workflow**), so the smoke tests check the new document root.

## Operations

| Task | How |
|---|---|
| Redeploy the branch head | Actions → Deploy → Run workflow, on `dev` or `main`. |
| Roll back | Actions → Rollback → Run workflow, from `dev` for staging or `main` for production. Leave the release blank for the previous release, or name one. Migrations are not reversed. |
| Change `.env` | Edit `shared/.env`, then run `php artisan optimize` in `current/backend`, because configuration is cached. Or redeploy. |
| List releases | `ssh … 'env APP_ROOT=<root> bash -s -- status' < deploy/remote/release.sh` |
| Restore a database dump | `gunzip -c backups/db/<release>.sql.gz \| mysql <database>`, after rolling back the code. |
| Clear a stale lock | If a run was killed mid-deploy and none is running, remove `APP_ROOT/.deploy.lock`. |
| Rotate the deploy key | Authorize the new key in cPanel, update `DEPLOY_SSH_PRIVATE_KEY` in both environments, then deauthorize the old key. |

After a switch, PHP's path cache can keep serving the previous release for up to about two minutes. The smoke tests retry for about a minute.

## Security notes

- Staging and production share one cPanel account, so the staging deploy key can also change production. The staging secrets are guarded by the `dev` branch: the `protect-dev` ruleset requires pull requests, and CODEOWNERS requires the admin's review for workflow and deploy changes. A separate cPanel account for staging would remove this shared risk.
- Deployment secrets live only in GitHub environments limited to `dev` and `main`. No workflow uses `pull_request_target`, and checkouts do not keep the token.
- Actions are pinned to commit SHAs. Dependabot proposes updates against `dev` weekly.
- Database dumps contain children's records. They are written with mode 0600 outside every document root, and the 10 newest are kept. Copy them off the server only to encrypted storage.

## Known gaps

- PDF generation (application summaries, donation documents) uses Browsershot, which needs Node.js and Chrome on the server. The tests fake PDFs, so CI does not exercise this. Check it on staging. If shared hosting cannot run Chrome, switch spatie/laravel-pdf to a driver that does not need it, such as DomPDF (`dompdf/dompdf`) or a hosted service.
- The Deploy workflow fails at the SSH step until section 4 is complete.
