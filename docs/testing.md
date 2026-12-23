# Backend checks and tests

Run commands from `backend/`. The commands below are read/validation steps
unless explicitly noted. Database-related tests require a test database whose
identity includes `test`; never point them at development or production.

## Static checks

```sh
bun run lint
bun run format
bun run typecheck
bun run check:architecture
bun run check:static
```

`check:static` runs lint, Prettier check, architecture governance and
`tsc --noEmit`. It does not generate Prisma/barrels, build, migrate, seed or
access the database. `check:architecture` creates temporary analysis reports and
removes them. `bun run metrics` is exploratory and writes `cloc.json` and
`depcruise.json` in the repository root; it is not a clean read-only check.

## Test layers

- Use-case/policy tests: next to use-case/policy code; mock/fake ports.
- Infrastructure helper tests: near repositories/helpers.
- HTTP/database integration tests: `tests/integration/`; use the isolated test
  DB and `clearDatabase()`.
- Playwright E2E: `tests/end2end/`; starts a server and uses test configuration.
- Architecture rule tests: `bun run test:architecture`.

Useful commands:

```sh
bun test src/domains/poems-management/use-cases/commands/create-poem/execute.test.ts
bun run test:unit
bun run test:integration
bun run test:e2e
```

`test:unit` selects use-case and policy directories explicitly, then runs the
explicit pure-unit list. It does not load the application entry point and does
not require PostgreSQL, network access, or `DATABASE_URL`. Repository helper
tests replace Prisma with mocks; `ClearDatabase.test.ts` verifies SQL/retry
behavior against a mocked client and does not contact a database. Router unit
tests use injected services (and a pass-through auth plugin where needed). The
users availability router test is classified as integration because the router
imports the shared authentication composition, whose current module initializes
Prisma during import.

`test:integration` and `test:e2e` explicitly run `test:prepare`, which applies
test migrations and therefore requires an isolated test database. They are the
infrastructure-dependent suites. `bun run test` is `test:all`: it prepares the
test DB and then runs all Bun tests, writing `bun.xml`. The integration suite
runs one file and one test at a time because each suite uses the shared database
and may truncate application tables in `beforeEach`.

## Aggregate commands: exact current behavior

- `bun run check` → `check:static` only.
- `bun run check:test` → test environment checks, static checks and `test:unit`.
- `bun run check:prod` → production environment checks, static checks and
  `test:unit`; it is not a production deployment test.
- `bun run check:all` → test environment checks, static checks and `test:unit`.
  **It does not run build, the complete test suite, integration tests or E2E.**
- `bun run check:e2e` → test env checks, then `test:e2e`; E2E prepares/migrates
  the test DB.

`check:env:*` inspects environment configuration and database identity.
`check:db-isolation` compares local development/test DB identities. Never use
reset/drop/migrate-prod commands as routine checks.

## Current evidence and limitations

Test existence is not a guarantee of current passing status. Check the latest
command output before relying on a result. The workflow in
`.github/workflows/ci.yml` runs environment checks, static checks, architecture
tests, unit tests, integration tests against a disposable PostgreSQL service and
a build. Branch-protection settings are unverified.

Use-case tests mock repositories, so they cannot verify SQL ownership filters,
database constraints or concurrent transactions. The notification ownership and
aggregation tests and the friendship race tests exercise these boundaries
against PostgreSQL.
