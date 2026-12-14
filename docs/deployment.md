# Backend build and deployment facts

This document records only behavior represented in repository files. It is not a
production runbook: hosting provider, production topology, CI deployment
pipeline, rollback procedure, backups and secret-management service are not
confirmed in this checkout.

## Build and run

```sh
bun run build
bun run start
```

The build emits `dist/`; start runs `dist/Server.js` with `NODE_ENV=production`.
The server listens on port `5000` unless `PORT` is set. Provide runtime
environment variables separately; never commit secrets.

## Docker image

`Dockerfile` uses a Bun build stage, installs from the lockfile, generates the
Prisma client and bundles the API. The runtime stage installs production
dependencies and copies the bundle, Prisma config and its environment-safety
helpers, plus Prisma schema/migrations. The config file is required because
Prisma 7 reads `datasource.url` from `prisma.config.ts` for `migrate deploy`;
the schema intentionally omits the URL. It requires `DATABASE_URL`. **The
container entry command runs `prisma migrate deploy` before starting the
server.** Consequently, starting/restarting a production-configured container
can apply pending migrations. Confirm target, compatibility and release
sequencing before use; this guide does not prescribe an unverified production
process.

Available local wrappers are `bun run docker:build`, `bun run docker:run` (reads
`.env.production`), `bun run docker:up`, and `bun run compose`. The runtime
image does not include a PostgreSQL service. `docker-compose.e2e.yml` is for
disposable E2E PostgreSQL, not a production topology.

## Environment and operational unknowns

`DATABASE_URL` is required. `JWT_SECRET_KEY` is required outside tests.
Cross-site cookie deployments require configured origins; enabling `TRUST_PROXY`
requires `TRUSTED_PROXY_IPS`. S3, cookie, upload, rate-limit and security
settings are detailed in [server-config README](../src/server-config/README.md).
Values and actual production configuration have not been inspected.

The rate limiter stores counters in process memory; multiple API replicas do not
share limits. Production behind a proxy must set `TRUST_PROXY=true` and
`TRUSTED_PROXY_IPS` to the actual proxy peer addresses. Forwarded IP headers are
used only for a trusted peer. `BOOTSTRAP_ALLOWED_IPS` is checked against the
resolved client IP; the bootstrap route also requires `BOOTSTRAP_SECRET`.
`CDN_URL_ALLOWLIST` must contain the approved media origins for production audio
association; an empty list now rejects such associations in production while
development/test behavior remains unchanged.

Login creates a persistent session and refresh rotates its stored token hash
atomically. Authenticated requests check the active session, so logout revokes
that device's session and copied access tokens are rejected on their next API
request. The browser coordinates concurrent refreshes with a Web Lock when
available. Other device sessions are not revoked by logout. See the
[authentication flow](./flows.md#authentication-and-browser-requests) and
[security behavior](./security.md#sessions). No production replica topology,
proxy header behavior, CDN/bucket access policy or secret delivery was available
for verification.

No health-check/deployment workflow or rollback instructions were found in this
repository. `/docs` serves OpenAPI when the normal server composition enables
docs; this alone is not a readiness/health endpoint guarantee.

## Database changes

Prisma schema and migrations are in
`src/generic-subdomains/persistance/prisma/`. Development uses
`bun run db:migrate:dev`; test uses `bun run db:migrate:test`; production script
is `bun run db:migrate:prod`. `db:reset:*` and `db:drop:*` are destructive and
are not deployment commands. Inspect migration compatibility and backups through
the actual operations process before a production release.
