# Agent instructions — backend

These instructions apply only inside `backend/`. The frontend is a separate
repository. Read the task-relevant canonical guide before changing code:

- [Onboarding and environment](docs/onboarding.md)
- [Current architecture and feature implementation](docs/architecture.md)
- [Authentication, poem and notification flows](docs/flows.md)
- [Checks and test side effects](docs/testing.md)
- [Build/deployment facts and unknowns](docs/deployment.md)
- [Contribution workflow](CONTRIBUTING.md)

## Operational rules

- Preserve user changes; inspect `git status` before and after work.
- Never assume an env file, database target or external service. Do not print
  environment values.
- Do not run reset/drop/seed/migration/integration/E2E commands unless the task
  requires it and the test target is explicitly confirmed as disposable.
  `test:integration`, `test:e2e` and `test` prepare/apply test migrations.
- `bun run check:static` is the non-database static gate. `bun run check:all`
  does **not** mean full suite/build/E2E; see `docs/testing.md`.
- Do not run fixers, generators or `bun run metrics` as read-only checks; they
  can rewrite or create files.
- Do not import Prisma/Elysia/adapters/concrete infrastructure into use-cases.
  Cross-domain access uses explicit `public/` contracts. Follow ports/adapters
  and composition rules in `docs/architecture.md`.
- Any schema change needs a migration, appropriate repository/tests, and
  `ClearDatabase.ts` updates where applicable.
- For visibility/security changes, inspect the use-case policy, repository
  filters, mapper output and API tests together.
- Keep error contracts stable where frontend behavior depends on them; do not
  leak native Prisma errors.

## Environment and current checkout

Run repository commands from this directory; do not hard-code a
developer-specific absolute path. See `docs/onboarding.md` for env loading and
required values. Local env files are machine-specific; do not expose their
contents. `.env.test` may be absent and must not be presumed to exist.

## Scope of CI claims

The checkout contains local validation scripts but no discoverable CI workflow
definition. Do not claim a check blocks merges unless the configured
CI/branch-protection settings are independently verified.
