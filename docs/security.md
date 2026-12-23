# Security behavior and known dependency risks

## Sessions

- PostgreSQL `Session` rows are keyed by a UUID and user ID. The database stores
  a SHA-256 digest of the signed refresh JWT, never its raw value.
- Login creates one row per device. Successful refresh conditionally replaces
  the stored hash and extends the seven-day expiry. Only one concurrent request
  can rotate a given token; stale reuse is rejected.
- Every authenticated access token is checked against its active, unexpired
  session row. Logout revokes that row, immediately invalidating copied access
  tokens on their next API request. Other device sessions remain active.
- Banned users cannot refresh and the current session is revoked. Suspended
  users retain existing authentication behavior; mutation use-cases enforce
  their status restrictions. Session rows older than 30 days after expiry or
  revocation are pruned during login. There is no scheduled cleanup worker.

## Database changes

`Session` is created by migration
`src/generic-subdomains/persistance/prisma/migrations/20261212000000_add_persistent_sessions/`.
The user foreign key cascades session removal on user deletion. The
administrative bootstrap's first-admin check and write now run in one PostgreSQL
transaction under a transaction-scoped advisory lock, so simultaneous bootstrap
calls cannot both pass the first-admin check.

## Dependency advisories reviewed for this validation

Backend `effect@3.20.0` was pinned exactly by `@prisma/config@7.10.1`, included
in the production dependency graph because Prisma CLI is installed with the
application, and used for Prisma configuration parsing during generate/migrate.
The `Schema.TemplateLiteral` ReDoS requires processing an attacker-controlled
template schema; the checked-in Prisma config is trusted local code. The pin is
overridden to patched `effect@3.22.1` (same major); Prisma client generation,
migrations and integration runs validate this pairing. Remove the override when
Prisma publishes a compatible patched pin.

The backend's three high `minimatch` findings all resolved to the `9.0.5` branch
used by `madge`'s development-only TypeScript dependency analysis. A
range-scoped override updates only `minimatch >=9 <10` to `9.0.9`; older `3.x`
and current `10.x` consumers retain their compatible major versions. The high
findings are absent from the production install after this change.

The frontend high `zod` finding resolves to `zod@3.25.76` under the development
only `@chakra-ui/cli@3.30.0`; the application and Orval use patched Zod 4. The
current Chakra CLI release still declares Zod 3, for which no patched 3.x
release is available. Forcing Zod 4 across that declared major range was not
considered a compatible fix. The CLI schemas validate local CLI inputs and are
not bundled into the frontend production artifact. The project owner accepted
this residual temporarily on 2026-12-13, with mandatory review by 2027-01-12.
The decision is limited to developer, type-generation and CI environments and is
not a claim that the vulnerable package is safe. Required controls and the
recorded decision are in
[`release/zod-risk-acceptance.md`](./release/zod-risk-acceptance.md).

Audit references:
[Effect GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw),
[minimatch GHSA-3ppc-4f35-3m26](https://github.com/advisories/GHSA-3ppc-4f35-3m26),
[minimatch GHSA-7r86-cg39-jmmj](https://github.com/advisories/GHSA-7r86-cg39-jmmj),
[minimatch GHSA-23c5-xmqv-rm74](https://github.com/advisories/GHSA-23c5-xmqv-rm74),
and
[Zod GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).

# Comment content and login limits

Comment creation and editing use the same word filter. The default list covers
several Portuguese and English profanity terms. Set `COMMENT_BLOCKED_WORDS` to a
comma-separated list to replace it. An empty value disables word filtering.
Matching ignores case and accents and uses whole words. This filter provides
basic input screening and does not replace moderation.

Login lockout entries are kept in process memory, expire after the configured
window or lockout duration, and are capped at 10,000 entries. When full, the
oldest entry may be evicted. Rate limiting remains a separate protection.
