# Backend onboarding

This guide applies to the backend repository (`backend/`). The HelloPoetry
workspace has a separate frontend repository beside it; backend scripts do not
run frontend checks.

## Requirements

- Bun (the project runtime and test runner).
- Node.js, used by Prisma CLI scripts.
- PostgreSQL for local persistence. A separate database whose name/schema
  identifies it as `test` is required for database tests.

Install the locked dependencies from this directory:

```sh
bun install
```

## Environment

`src/server-config/utils/loadEnv.ts` loads the first existing file from
`.env.${NODE_ENV}` and `.env`. If `NODE_ENV` is unset, `BUN_ENV` is used, then
`BUN_TEST` selects `test`, otherwise the default is `development`. Start and
database scripts generally set `NODE_ENV` explicitly.

Create a local `.env.development` (not committed) containing the values needed
by your environment. `DATABASE_URL` is required and its database/schema must
identify as development (`dev` or `development`). Outside tests,
`JWT_SECRET_KEY` is required. `TRUST_PROXY=true` requires `TRUSTED_PROXY_IPS`;
production cross-site cookies require a configured CORS origin. Upload
configuration is described in
[server-config security notes](../src/server-config/README.md). Do not copy
production credentials into local files.

The repository includes a safe `.env.example` template for deployment. Replace
every placeholder and inject secrets through the deployment secret manager; do
not use the example values as-is. `validateEnv.ts` lists all recognized
variables and determines which are required for the selected `NODE_ENV`.
`bun run check:env:dev` also checks that `.env.development` and `.env.test`
point to different database identities; it does not provision a database.

## Start the development server

Provision a local PostgreSQL database, set its URL, then run:

```sh
bun run db:generate
bun run db:migrate:dev
bun run dev
```

The API listens on port `5000` by default and uses `/api/v1`. OpenAPI is served
at `/docs`. `PORT` can change the listener port.

## Repository orientation

- `src/Index.ts`: Elysia application and plugin/router composition.
- `src/Server.ts`: environment bootstrap and listener.
- `src/domains/`: feed, friends, interactions, moderation, notifications, poems
  and users.
- `src/generic-subdomains/`: authentication, persistence (directory spelling is
  `persistance`) and generic infrastructure.
- `src/shared-kernel/`: shared types, validators, policies, events and hashing.
- `tests/`: integration and end-to-end suites; use-case tests are colocated with
  source.
- `architecture-analysis/`: architecture rules, ADRs and metrics.

Read [architecture](architecture.md), [flows](flows.md), and
[testing](testing.md) before changing a domain or persistence behavior.

## Local database safety

Development and test commands explicitly select their environment and validate
the database identity. Never use `db:reset:*`, `db:drop:*`, `db:migrate:prod`,
or `db:reset:prod` against an unverified target. `db:migrate:dev` changes the
development database; `db:migrate:test` changes the test database. See
[deployment](deployment.md) for Docker behavior.
