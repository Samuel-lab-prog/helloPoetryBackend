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

## Dependency auditing

Run `bun audit` against the committed Bun lockfile to check current advisories.
Overrides in `package.json` constrain affected transitive packages. Review them
when upstream dependencies release compatible fixes.

# Comment content and login limits

Comment creation and editing use the same word filter. The default list covers
several Portuguese and English profanity terms. Set `COMMENT_BLOCKED_WORDS` to a
comma-separated list to replace it. An empty value disables word filtering.
Matching ignores case and accents and uses whole words. This filter provides
basic input screening and does not replace moderation.

Login lockouts and rate limits use PostgreSQL counters shared by API replicas.
Counters expire according to the configured windows and are pruned every minute.
Keys are hashed before storage. Counter storage must be available for protected
requests; a database failure can prevent requests from completing.
