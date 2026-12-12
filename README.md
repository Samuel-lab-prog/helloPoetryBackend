# HelloPoetry backend

TypeScript/Bun API for the HelloPoetry poetry social network. The backend is a
domain-oriented modular monolith using Elysia, Prisma and PostgreSQL. The
frontend is maintained in the adjacent `frontend/` repository.

## Start here

1. Follow [local onboarding](docs/onboarding.md) to install requirements,
   configure the environment and start the API.
2. Read [architecture](docs/architecture.md) to find a domain and understand its
   boundaries.
3. Use [flows](docs/flows.md) for authentication, poem persistence and
   notification behavior.
4. See [testing](docs/testing.md) for exact commands and their database effects.
5. See [deployment facts and limits](docs/deployment.md) before building or
   running a container.
6. [Contributing](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) describe
   contribution workflow and repository-specific agent instructions.

## At a glance

- API prefix: `/api/v1`; OpenAPI: `/docs`.
- Source: `src/domains/`, `src/generic-subdomains/`, `src/shared-kernel/`.
- Prisma schema and migrations: `src/generic-subdomains/persistance/prisma/`.
- Local read-only quality gate: `bun run check:static`.
- `bun run check:all` is not a full build/integration/E2E gate; see
  [testing](docs/testing.md).

## Architecture decisions

The ADR index is
[architecture-analysis/adrs/README.md](architecture-analysis/adrs/README.md).
Current source/checker behavior is described in
[docs/architecture.md](docs/architecture.md); ADR status and enforcement must be
read separately.
