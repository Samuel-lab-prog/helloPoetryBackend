# Controlled release runbook — HelloPoetry 1.0

This is a provider-neutral sequence grounded in repository behavior. It is
**not** a deploy instruction until all `[owner/provider]` fields are filled and
approved. Do not execute this document against production without an approved
change window, backup, access, and named operator. No deploy was run while
preparing it.

## 0. Release controls

Record the release tag, immutable backend image digest, frontend deployment ID,
database target identity (host/database only; do not put credentials in the
record), operator, approver, window, backup location, restore operator and
rollback decision. Confirm the target is the intended production account and
that test/dev credentials are not reused. Confirm the Zod acceptance remains
within its review period and public policies have the required owner/legal
approval. Do not open beta access until an effective control covers both the
frontend and separately hosted API.

The backend container runs `prisma migrate deploy` at startup, before serving
the API. Therefore a new API container can change the database. Use one
controlled backend instance for the first start; do not scale concurrent
migration-starting containers until migrations finish and the API is ready.

## 1. Infrastructure readiness matrix

| Service           | Present in repository                                                                        | Production configuration still required                                                                               | Variables/configuration                                                                                                                                                  | Provision and validate                                                                                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend          | Vite build, `dist/`, `vercel.json`, SPA route fallback and HTML `no-cache` header rule       | Vercel project/team, build command/output, production env, domain and deploy access                                   | Build-time `VITE_API_URL`; optional `VITE_ERROR_TELEMETRY_URL`                                                                                                           | Configure Vercel project from approved repository; set API URL to backend `/api/v1`; build; check served HTML header, chunk URL, missing-asset 404 and deep-link fallback                  |
| Backend API       | Bun server, Docker multi-stage image, port 5000 default; Docker startup runs migrations      | Registry, runtime host/orchestrator, replica policy, TLS/proxy, secret delivery, network and restart policy           | `NODE_ENV=production`, `PORT`, `DATABASE_URL`, `JWT_SECRET_KEY`, CORS/cookie settings, proxy settings, bootstrap settings; optional storage/security/rate settings below | Build image with lockfile; deploy one instance; inspect migration logs without printing env; call configured API route and verify server logs/readiness externally                         |
| PostgreSQL        | Prisma schema and tracked migrations; no production DB provisioner                           | Managed PostgreSQL, private network, credentials rotation, capacity, encryption, retention and HA                     | `DATABASE_URL`                                                                                                                                                           | Provision managed DB; verify target identity and connectivity; record pre-migration backup; compare `prisma migrate status`/startup logs; validate schema and application read/write smoke |
| S3 object storage | AWS SDK/presigned upload flows; S3Mock only for disposable test                              | Bucket, IAM least privilege, region, provider-specific CORS, encryption, lifecycle and public/private access decision | `S3_BUCKET_NAME`, `AWS_REGION`, access keys/session token or platform identity, optional `S3_ENDPOINT`, `S3_PUBLIC_BASE_URL`, `CDN_URL_ALLOWLIST`, upload limits         | Provision a dedicated bucket and credentials/role; validate avatar/audio presigned upload, read path, unauthorized association rejection, size/type rejection and cleanup policy           |
| CDN/media origin  | Application supports configured public media URL and allowlist; production CDN not confirmed | CDN distribution, origin access, HTTPS, cache policy, invalidation and URL allowlist                                  | `S3_PUBLIC_BASE_URL`, `CDN_URL_ALLOWLIST`                                                                                                                                | Confirm only intended media origins are allowed; test upload then retrieval, caching, authorization and deletion/lifecycle behavior                                                        |
| Domain and HTTPS  | CORS/cookie support; no production domain confirmed                                          | DNS, certificates, TLS policy, canonical frontend/API origins, renewal                                                | `FRONTEND_URL`, `CORS_ORIGIN`, optionally `COOKIE_DOMAIN`, `CROSS_SITE_COOKIES`                                                                                          | Provision DNS/certificates; verify HTTPS and exact allowed origins; test cookie `Secure`, `HttpOnly`, `SameSite`, CSRF and CORS in browser                                                 |
| Reverse proxy     | Trusted forwarded-IP support exists but defaults untrusted                                   | Proxy addresses and header behavior; TLS termination; request/body/timeout limits                                     | `TRUST_PROXY`, `TRUSTED_PROXY_IPS`, `BODY_LIMIT_BYTES`                                                                                                                   | Configure only actual peer IPs; ensure proxy overwrites incoming forwarded headers; verify resolved client IP/rate-limit and bootstrap restrictions                                        |
| Backups/restore   | No backup schedule or restore automation confirmed                                           | Snapshot/PITR policy, encrypted offsite storage, retention, restore owner and RPO/RTO                                 | Provider-specific; not application env vars                                                                                                                              | Create pre-release backup; restore to a separate isolated DB; verify row/schema/application checks; record recovery evidence                                                               |
| Logs              | Structured application logging exists; hosted sink/retention not confirmed                   | Sink, access controls, redaction, retention and alert routing                                                         | provider-specific; app records `NODE_ENV` and configured log behavior                                                                                                    | Verify request/error logs, sensitive fields redacted, retention and alert delivery with synthetic events                                                                                   |
| Monitoring/health | No dedicated health/readiness endpoint confirmed                                             | Availability/error/latency/DB/storage alerts, uptime checks and incident owner                                        | provider-specific                                                                                                                                                        | Until a health endpoint is explicitly confirmed, use platform process/TCP checks plus a safe non-mutating API request; validate alert delivery                                             |

### Backend environment checklist

Set values only in the approved secret manager/runtime. Never paste values into
Git, tickets, shell history or release records.

- Required by current startup validation: `DATABASE_URL`, `JWT_SECRET_KEY`
  outside tests.
- Cross-site cookie deployment: `CROSS_SITE_COOKIES=true`, exact `CORS_ORIGIN`
  (the validator requires it for production in this mode); `FRONTEND_URL` is
  also recognized as a CORS fallback by runtime CORS config, but is not a
  substitute for that validation requirement.
- Proxy deployment: `TRUST_PROXY=true` only when behind the configured proxy and
  `TRUSTED_PROXY_IPS` containing actual proxy peers.
- Admin bootstrap: one-time `BOOTSTRAP_SECRET`, `BOOTSTRAP_ALLOWED_IPS`
  restricted to a verified operator egress IP. These are not part of the general
  startup validator. Remove/rotate both after bootstrap; route must reject other
  IPs and missing/incorrect secret.
- Media: `S3_BUCKET_NAME`, `AWS_REGION`, provider credentials/role,
  `S3_PUBLIC_BASE_URL`, `CDN_URL_ALLOWLIST`; add `S3_ENDPOINT` only for an
  intentionally S3-compatible non-AWS endpoint. For Cloudflare R2, set
  `AWS_REGION=auto`; the application uses a presigned `PUT` URL with the
  requested content type and exact content length when `S3_ENDPOINT` is set. It
  does not request automatic SDK checksums for S3-compatible endpoints. For R2,
  configure its access key ID and secret without `AWS_SESSION_TOKEN`; the
  application omits session tokens from R2 signatures. Configure bucket CORS for
  the frontend origin and `PUT`, `GET`, and `HEAD`. AWS S3 without `S3_ENDPOINT`
  continues to use presigned form `POST` uploads with a content-length range
  condition.
- Recheck documented options for `CSRF_ENABLED`, `CSRF_ORIGIN_ALLOWLIST`, cookie
  flags, security headers, upload limits, JWT issuer/audience, auth lockout and
  rate-limit settings in
  [`server-config README`](../../src/server-config/README.md). Do not set
  undocumented values.

## 2. Candidate verification before deployment

From `frontend/`:

```sh
bun install --frozen-lockfile
bun run generate
bun run check:static
bun run test:run
bun run build
```

From `backend/`:

```sh
bun install --frozen-lockfile
bun run check:static
bun run test:unit
bun run build
```

Run `bun run test:e2e:integrated` from frontend only when intentionally using
its disposable PostgreSQL/S3Mock runner and after verifying Docker/ports and
accepting the printed disposable target. Do not point test scripts to a
production database or bucket.

Use explicit selective staging of the reviewed release files. Do not stage
`frontend/test-results/`, local `.env*`, `node_modules/`, `dist/`, or generated
local reports. The `package-lock.json` files are not the verified install path;
CI uses Bun and `bun.lock`.

## 3. Backup and migration gate

1. Freeze unrelated schema changes and verify the exact release image/tag.
2. Ask the database provider to create a consistent encrypted snapshot/PITR
   marker and confirm it completed. Record its provider ID and restore point (do
   not put a connection secret in the log).
3. If a portable export is part of the approved process, use the provider's
   secure job/secret injection for `PGSERVICEFILE` and `PGPASSFILE` (password
   file permissions restricted to the operator), then run
   `pg_dump --dbname="service=hello-poetry-release" --format=custom --no-owner --no-privileges --file="$BACKUP_FILE"`.
   Store the file in the approved encrypted backup destination. Do not place a
   URI/password in a command argument or shell history. Restore exercises must
   target a new isolated database, not production; use the provider secret
   injection for a distinct restore service, for example
   `pg_restore --dbname="service=hello-poetry-restore" --no-owner "$BACKUP_FILE"`.
   Ensure that restore target is newly provisioned and empty; do not use a
   `--clean`/drop option.
4. Inspect the release migration list against the baseline and verify backup
   restore procedure and compatibility/rollback decision with the database
   owner.
5. Deploy exactly one backend instance. Docker startup applies
   `prisma migrate deploy` and then starts `bun dist/Server.js`; capture
   migration success and startup status. Do not run `db:reset:*`, `db:drop*`,
   `migrate reset`, or `db push` against production.
6. If migration fails, stop rollout. Do not blindly restart replicas or reverse
   SQL. Follow the migration-specific recovery decision. For
   incompatible/destructive changes, restore to a new database and perform an
   owner-approved connection cutover; a generic automatic migration rollback is
   not available in this repository.

## 4. Publish order and validation

1. **Backend first:** deploy the approved immutable image with the environment
   above and one startup instance. Confirm migration logs, platform process/TCP
   check, and a non-mutating API response.
2. Validate CORS, CSRF, cookies and proxy resolution using the production
   browser origins before opening public traffic. Confirm no secret appears in
   logs.
3. **Frontend second:** build with the production `VITE_API_URL`; deploy to the
   configured Vercel project and production domain. Keep the previous deployment
   available for rollback.
4. Check the live HTML response has `Cache-Control: no-cache` (or the platform's
   equivalent); an existing fingerprinted asset returns JavaScript with a
   long-lived immutable cache policy if the platform config supplies one. The
   repository currently sets only HTML no-cache and does not set immutable asset
   headers.
5. Request a deliberately nonexistent `/assets/__release_missing__.js`; it must
   return a non-2xx response (normally 404) and must not return `text/html`. A
   deep application route must still return the SPA document.
6. Open the app, record the deployed HTML asset filenames, then publish a second
   test deployment in a controlled window or use a non-production deployment to
   verify stale-tab recovery: a request for the previous deployment's missing
   chunk should 404 and the client should reload at most once within its
   30-second session cooldown. Do not break current production assets to induce
   a test.
7. After both releases, perform the smoke checklist below and restart one
   backend instance during a maintenance window; confirm it returns to ready
   state and persisted data remains available.

### Vercel commands/configuration

The repository includes `vercel.json`, but no Vercel project ID/link metadata
was found. Both `bun.lock` and `package-lock.json` exist, and the npm lock root
specs differ from the manifest. Vercel selects an install tool from lockfiles,
so do not rely on autodetection for this candidate. In the approved project's
Build & Development Settings explicitly set Install Command to
`bun install --frozen-lockfile`, Build Command to `bun run build`, and Output
Directory to `dist`; confirm the build log reports Bun and the locked install.
The current Vercel config does not pin Bun's minor version, so verify the
installed version is compatible with CI-tested Bun 1.4.0. Set production
`VITE_API_URL` to the backend `/api/v1`. Link the correct project in the owner's
approved Vercel account; the exact authenticated CLI command depends on
project/team linkage and is intentionally not invented here. Review the project
preview first; promote only the approved production deployment.

### Beta access gate — required before invitations

The app has public registration and no invite-code or user-allowlist mechanism.
In Vercel Project Settings → Security → Deployment Protection, `All Deployments`
with Vercel Authentication can restrict Vercel-hosted URLs to authorized Vercel
team accounts; add only the approved testers and verify the plan/account member
limits. It does not protect the separately hosted API origin: requests can be
sent directly to that origin, and CORS is not authorization. The frontend does
not proxy API calls through a protected Vercel route.

Thus, Vercel frontend protection alone is not an invite-only control for this
system. The owner must choose and verify an access gateway that enforces invited
identity on both frontend and API requests, or approve the smallest backend-side
registration/API gate required for this deployment. No gate or invitation system
was implemented. Confirm the actual Vercel plan and protection settings; Vercel
documents `All Deployments` protection with Vercel Authentication, while other
methods/plan limits vary.

## 5. Bootstrap administrator

1. Configure `BOOTSTRAP_SECRET` and `BOOTSTRAP_ALLOWED_IPS` only for the short
   bootstrap window. The IP allowlist is checked against the resolved client IP
   and an empty allowlist denies access.
2. From the approved allowlisted operator egress, submit
   `POST /api/v1/internal/bootstrap-admin` with the documented account fields
   and header `x-bootstrap-secret`; send the request through a secure
   secret-injected operator tool, not a command history or shared ticket.
3. Confirm the account's role through an authenticated admin UI/API check
   without logging returned personal data. Confirm a second unauthorized IP and
   invalid secret are rejected if a safe controlled check is available.
4. Immediately remove the temporary bootstrap variables, rotate the bootstrap
   secret, restart/reload the backend, and confirm bootstrap is no longer
   available.

## 6. Post-publish smoke tests

Use two controlled accounts and test content; avoid real user content in release
validation.

- Registration: CSRF bootstrap, validation, successful new account and no
  accidental signed-in session on the public registration flow.
- Login/session: login, same-tab and multi-tab authenticated requests, refresh,
  logout, and confirm the logged-out device's copied tokens fail on the next
  authenticated API request.
- Profile: edit display profile and upload/display an avatar from the
  production-configured storage; check file type/size constraints.
- Poem publication: create a draft, publish as author, confirm moderation state
  and moderator approval, then read from a second account with expected
  visibility.
- Editing/deletion: confirm the deliberate restriction on editing approved
  poems; delete an owned published poem and confirm another account can no
  longer fetch it.
- Moderation: reject/remove test content; verify user suspension/ban behavior
  and session effects.
- Media: upload and play a test audio file; verify signed upload path,
  CDN/public read, association ownership, MIME/size rejection, and failed-upload
  retry behavior.
- Social/discovery: filter feed/search, comments/reactions, friendship/block if
  included in release smoke; verify public/private/friends/unlisted boundaries
  with the second account.
- Notifications: generate a controlled notification through an interaction
  exposed by the current interface, then read and remove it. Do not announce
  mentions as a user-facing 1.0 feature.
- Logs/alerts: confirm errors are observable without credential/token/content
  leaks; validate at least one test alert reaches its configured recipient.
- Restart: restart one API instance, repeat login/read/write smoke with test
  content, and confirm database and uploaded media persist.

### Cloudflare R2 smoke test

After the owner authorizes writes to the configured bucket, provide the R2
credentials through the environment or the local production environment file.
Set `S3_ENDPOINT` to the account's HTTPS S3 API origin without a bucket path,
`S3_BUCKET_NAME` to the bucket name, and `AWS_REGION` to `auto`. Set
`S3_PUBLIC_BASE_URL` and `FRONTEND_URL` to the deployed media base and frontend
origin. Keep credentials out of commands and logs.

From the backend directory in PowerShell run

```powershell
$env:NODE_ENV = 'production'
bun --no-env-file scripts/smoke-r2.ts --allow-r2-smoke
```

The script signs uploads through the application storage service. It checks
preflight and public-read CORS, signed content type, image and WAV bytes,
synthetic owner prefixes, and rejection of an expired URL. It checks that each
unique test key is absent before attempting a write and verifies deletion
afterwards. If cleanup fails, record the reported test key for manual removal.
The script does not connect to the application database. Verify account and poem
ownership through the application smoke tests and the authorization unit tests
separately.

## 7. Rollback and restore

- **Frontend:** promote the last known-good Vercel deployment. Recheck API URL,
  CORS, cookies, and asset requests; a frontend rollback cannot undo a backend
  schema change.
- **Backend:** redeploy the previous immutable image only if the migration is
  backward compatible. The image startup will still run pending migrations;
  inspect the migration table first and do not assume the old binary can use the
  new schema.
- **Database:** do not run destructive reverse SQL based on guesswork. If
  restore is required, restore the approved snapshot to a new isolated managed
  database, validate schema/data/application access, then have the owner approve
  a controlled endpoint/credential cutover. Preserve the failed database for
  investigation until retention/security approval.
- **Media:** confirm object versions/backups/lifecycle and CDN cache
  invalidation with the storage provider; database rollback alone does not
  restore deleted objects.
- Record decision, snapshot/deployment IDs, operator, validation and incident
  follow-up. No generic automated database rollback or restore command is
  configured by this repository.
