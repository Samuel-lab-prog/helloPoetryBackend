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
helpers, plus Prisma schema/migrations. The container applies pending Prisma
migrations using the runtime database configuration before starting the server.
Startup fails if migration fails. Review backups and migration compatibility
before deploying. For a separate release step, use `bun run db:migrate:prod`
with the confirmed production configuration.

Use `/api/v1/health/live` for process liveness and `/api/v1/health/ready` for
database readiness. Readiness returns HTTP 503 when the database check fails.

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

Rate limits and login lockouts share PostgreSQL counters across replicas. Apply
the shared security counters migration before starting the updated API. Each
request subject to rate limiting accesses the database, so monitor database
capacity and availability. Production behind a proxy must set `TRUST_PROXY=true`
and `TRUSTED_PROXY_IPS` to the actual proxy peer addresses. Forwarded IP headers
are used only for a trusted peer. `BOOTSTRAP_ALLOWED_IPS` is checked against the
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

No deployment workflow or rollback instructions were found in this repository.
`/docs` serves OpenAPI when the normal server composition enables docs.

## Database changes

Prisma schema and migrations are in
`src/generic-subdomains/persistance/prisma/`. Development uses
`bun run db:migrate:dev`; test uses `bun run db:migrate:test`; production script
is `bun run db:migrate:prod`. `db:reset:*` and `db:drop:*` are destructive and
are not deployment commands. Inspect migration compatibility and backups through
the actual operations process before a production release.

## Notification delivery

Notification jobs are stored in PostgreSQL and retried by API replicas every
five seconds, with exponential backoff up to five minutes. Workers use row
locking to avoid processing the same job concurrently. Monitor the
`NotificationJob` backlog and attempts. Failed jobs remain available for retry
until processed or manually investigated.

The job is enqueued after the originating business operation commits. A crash or
database failure before enqueue can still lose the notification event. A
transactional outbox would be needed to cover that gap.
