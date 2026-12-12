# Contributing to the backend

Run commands from `backend/`. Keep changes within the owning domain and preserve
the dependency direction documented in [architecture](docs/architecture.md).

## Change workflow

1. Identify the owning domain, similar use-case and public contracts.
2. For application behavior, update ports/models/schemas as needed, implement
   the use-case, and add/update its colocated test.
3. Implement persistence in infra, map Prisma shapes explicitly, and wire the
   use-case in `Composition.ts`.
4. For HTTP behavior, expose it through a domain router and keep route
   validation/transport concerns at that boundary.
5. For persisted schema changes, update Prisma schema, add a migration, update
   `ClearDatabase.ts` for new tables, and add repository/integration coverage.
6. Update frontend/API consumers when a contract changes. Frontend is a separate
   repository.
7. Run the narrowest relevant test and `bun run check:static`. Use
   integration/E2E only with an explicitly isolated test DB; those commands
   apply migrations.

## Commands that can affect a database

`db:migrate:dev`, `db:migrate:test`, `db:migrate:prod`, `db:reset:*`,
`db:drop:*`, `db:seed`, `test`, `test:integration` and `test:e2e` have database
effects, as described in [testing](docs/testing.md). Confirm `NODE_ENV` and
target first. Never use reset/drop on an unverified target.

Do not run `lint:fix`, `format:fix`, generators or `bun run metrics` as if they
were read-only validation: they modify files or create outputs. Use `lint`,
`format`, `typecheck`, `check:architecture` and `check:static` for validation.

## Commits

The repository uses Conventional Commit prefixes (`feat:`, `fix:`, `refactor:`,
`docs:`, `style:`, `test:`, `chore:`). This is a repository convention, not a
release process.
