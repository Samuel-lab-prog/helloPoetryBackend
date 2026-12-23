# Backend architecture

## Current system

HelloPoetry backend is a TypeScript/Bun API implemented as a domain-oriented
modular monolith. Elysia serves HTTP, Prisma 7 maps PostgreSQL, and domain
composition roots wire ports to infrastructure. The main entry points are
`src/Server.ts` and `src/Index.ts`.

```mermaid
flowchart LR
  Client[Frontend or API client] -->|/api/v1 HTTP| Elysia
  Elysia --> Plugins[Auth, validation, CSRF, CORS, errors, security]
  Elysia --> Router[Domain adapters]
  Router --> UseCase[Use cases and policies]
  UseCase --> Port[Domain-owned ports]
  Infra[Repositories and external services] -. implements .-> Port
  Infra --> Prisma[Prisma] --> DB[(PostgreSQL)]
  UseCase --> Bus[In-process event bus]
  Bus --> Notifications[Notification listeners]
```

## Source tree and ownership

| Path                                    | Responsibility                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `src/domains/feed-engine`               | Authenticated home-feed query.                                                                     |
| `src/domains/friends-management`        | Requests, friendship state and blocks.                                                             |
| `src/domains/interactions`              | Poem/comment likes and comments/replies.                                                           |
| `src/domains/moderation`                | Moderation actions, sanctions and queries.                                                         |
| `src/domains/notifications`             | Notification use-cases, persistence contracts and event listeners.                                 |
| `src/domains/poems-management`          | Poem lifecycle, visibility, collections, saved poems, tags, audio and moderation status.           |
| `src/domains/users-management`          | Registration, profiles, lookup and user administration contracts.                                  |
| `src/generic-subdomains/authentication` | Login, authenticate, refresh, JWT and auth plugin.                                                 |
| `src/generic-subdomains/persistance`    | Prisma client, schema, migrations, filters and persistence helpers. Keep the established spelling. |
| `src/generic-subdomains/utils`          | HTTP/security/error/logging and other technical helpers.                                           |
| `src/shared-kernel`                     | Shared contracts, types, validators, policies, hash and in-process events.                         |
| `src/server-config`                     | Environment, server, CORS, auth, rate-limit and startup settings.                                  |

Most domains use `Composition.ts`, `adapters/`, `ports/`, `use-cases/`,
`infra/`, and `public/`; exact folders vary. Use-cases live under
`commands/<action>/execute.ts` or `queries/<action>/execute.ts`, with
`execute.test.ts` nearby. Repositories are split into commands and queries where
applicable.

## Dependency rules in the current checker

The intended and enforced direction is:

```text
adapters -> use-cases -> ports <- infra
```

- Use-cases depend on application-owned ports, models and domain policies. They
  do not import Prisma, Elysia routers, adapters or concrete infrastructure.
- Infrastructure implements ports and may use Prisma and external libraries. It
  does not call use-cases/adapters.
- Adapters define routes, schemas, extract request/auth data and invoke
  preassembled services. They do not query Prisma directly or own business
  policy.
- `Composition.ts` assembles factories, repositories and routers; it is an
  orchestration boundary.
- Cross-domain calls go through that domain's explicit `public/` contract. Do
  not import another domain's internals.
- Query ports read; command ports mutate. Port models/DTOs belong in `ports/`;
  Elysia schemas belong in `ports/schemas/Index.ts`.
- Case-sensitive import paths matter for Linux builds.

### Use-case consistency

`bun run check:architecture` checks production files under `use-cases/` for
direct imports of concrete infrastructure and direct throws of `Error`. Each
`execute.ts` must export at least one named factory and export only factories. A
factory must return a callable directly. The existing factory rule also checks
its dependency parameter and name. Multiple factories are allowed where needed,
as in session refresh.

The paired `execute.test.ts` must contain a suite and at least one active test
with an `expect` call in its callback. This is a structural check of the test
source and does not measure behavioral coverage.

### Layer consistency

`bun run check:architecture` also checks top-level port files for direct
framework and infrastructure imports. Schemas under `ports/schemas/` may use
Elysia. Adapters may not import infrastructure or use-case factories directly.
Composition may wire concrete services and repositories but may not import the
Prisma client. Factory and router calls in composition receive one argument.

Repository exports named as repositories must declare their port contract. Query
repositories may not call Prisma mutation methods through the imported client or
its transaction callback. TypeScript checks the actual compatibility of
repository implementations and composition arguments with their contracts. These
syntax checks do not prove runtime behavior or detect arbitrary raw SQL,
indirect calls or authorization mistakes. Cover those with focused tests.

Command failures carry a code and optional message. Native Prisma errors are
kept out of the result contract. The Prisma error handler sanitizes unknown
errors before returning or throwing them.

Run `bun run test:architecture` to test the rules with accepted and rejected
examples.

Existing violations are listed individually in
`architecture-analysis/src/governance/legacy-findings.json`. The checker reports
them as legacy findings, blocks new violations, and flags stale exceptions. When
resolving a finding, remove its corresponding exception and run
`bun run check:architecture` and `bun run test:architecture`.

`backend/AGENTS.md` is operational guidance; `architecture-analysis/adrs/`
retains decisions and rationale. The current executable policy is
`bun run check:architecture` plus configured dependency-cruiser rules. Metric
reports are signals unless a check explicitly makes them blocking. CI
hosting/branch protection is not configured in files found in this checkout and
cannot be verified here.

## Adding a backend capability

Use the existing owning domain and a neighboring implementation as the template.
For example, poem creation is in
`domains/poems-management/use-cases/commands/create-poem/execute.ts`, with a
port, Prisma repository, composition and router.

1. Define/update application-owned port/model/schema contracts.
2. Implement the command/query factory and its unit test.
3. Implement persistence or external service adapters and mapping helpers.
4. Wire dependencies in the domain `Composition.ts`.
5. Expose the route through an adapter and response schema when it is an HTTP
   capability.
6. Add integration/E2E coverage if the behavior crosses HTTP, auth, cookies or
   database boundaries.
7. Update `ClearDatabase.ts` and migrations if adding persisted entities.
8. Run focused tests, then `bun run check:static`; choose integration/E2E only
   with an isolated test database.

Do not create cross-domain imports for convenience. Use public contracts or
preserve small duplication, consistent with existing boundaries.
