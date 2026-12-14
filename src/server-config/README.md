# Server configuration and security reference

This is the configuration reference closest to the implementation. For local
setup see [`backend/docs/onboarding.md`](../../docs/onboarding.md); for
deployment limits see [`backend/docs/deployment.md`](../../docs/deployment.md).
The validator and consuming source files remain authoritative if this reference
drifts.

## Environment loading and validation

`utils/loadEnv.ts` loads `.env.${NODE_ENV}` first and falls back to `.env`. When
`NODE_ENV` is unset, it uses `BUN_ENV`, then `BUN_TEST`, then `development`.
`prisma.config.ts` imports the environment loader too. Avoid assuming that a
local env file exists, and never publish its values.

`utils/validateEnv.ts` recognizes the variables grouped below and checks
conditional requirements. It prints variable names and set/empty state, not
their values.

| Requirement         | Condition in current validator                                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`      | Required in every environment; `databaseSafety.ts` also checks that the DB identity matches the selected environment.                                                            |
| `JWT_SECRET_KEY`    | Required except when `NODE_ENV=test`; test token config has an intentional test-only fallback.                                                                                   |
| `CORS_ORIGIN`       | Required by `validateEnv` in production when `CROSS_SITE_COOKIES=true`. `FRONTEND_URL` is a CORS fallback in `cors/variables.ts`, but does not replace this validator condition. |
| `TRUSTED_PROXY_IPS` | Required by validation when `TRUST_PROXY=true`; production rate-limit config rejects an empty trusted list.                                                                      |

S3 variables, bootstrap credentials, and optional tuning settings are not in
that startup-required table. Their consumers may still require valid
configuration for the related feature. `storage.service.ts` uses AWS SDK
configuration and has code defaults for region/bucket; successful upload still
requires an accessible storage setup.

## Recognized settings

The exhaustive current list is `ALL_ENV_VARS` in `utils/validateEnv.ts`. It
includes:

- Database/runtime: `DATABASE_URL`, `NODE_ENV`, `PORT`, `BODY_LIMIT_BYTES`.
- Auth/cookies/CSRF: `JWT_SECRET_KEY`, `JWT_ISSUER`, `JWT_AUDIENCE`,
  `JWT_REQUIRE_CLAIMS`, `COOKIE_DOMAIN`, `CROSS_SITE_COOKIES`, `CSRF_ENABLED`,
  `CSRF_ORIGIN_ALLOWLIST`, `CSRF_SKIP_PATHS`.
- CORS/proxy: `CORS_ORIGIN`, `FRONTEND_URL`, `TRUST_PROXY`, `TRUSTED_PROXY_IPS`.
- Abuse/security controls: `SECURITY_HEADERS_ENABLED`,
  `AUTH_LOCKOUT_DURATION_MS`, `AUTH_LOCKOUT_THRESHOLD`,
  `AUTH_LOCKOUT_WINDOW_MS`, `AUTH_RATE_LIMIT_DURATION_MS`,
  `AUTH_RATE_LIMIT_MAX`, `RATE_LIMIT_CONTEXT_SIZE`, `RATE_LIMIT_ERROR_JSON`,
  `RATE_LIMIT_HEADERS`, `RATE_LIMIT_SKIP_PATHS`.
- Storage/uploads: `S3_BUCKET_NAME`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`,
  `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`, `S3_PUBLIC_BASE_URL`,
  `S3_ENDPOINT` (optional custom S3-compatible endpoint; used by isolated media
  E2E), `S3_SIGNED_URL_EXPIRES_IN`, `MAX_AVATAR_UPLOAD_BYTES`,
  `MAX_POEM_AUDIO_UPLOAD_BYTES`, `CDN_URL_ALLOWLIST`.
- Hashing: `BCRYPT_SALT_ROUNDS`.

The internal bootstrap endpoint also reads `BOOTSTRAP_SECRET` and
`BOOTSTRAP_ALLOWED_IPS` directly; these are not in `ALL_ENV_VARS` and are not
validated as general startup requirements. See
`domains/users-management/adapters/InternalRouter.ts` and
`generic-subdomains/utils/security/csrfPlugin.ts` for current behavior.

## Defaults and behavior

- `PORT`: `5000`; `BODY_LIMIT_BYTES`: 1,000,000.
- Security headers default on; the server setting can disable them with
  `SECURITY_HEADERS_ENABLED=false`.
- Cross-site cookies default off. Cookie auth uses `HttpOnly` for
  access/refresh; CSRF cookie is readable by frontend code. Cookies use `Secure`
  in production or cross-site mode and `SameSite=None` for cross-site mode,
  otherwise `Lax`.
- CSRF turns on when `CSRF_ENABLED`, cross-site cookies, or configured
  cross-site CORS is active. Unsafe requests require an allowed Origin/Referer
  and matching CSRF cookie/header, except configured skip cases. Login is a
  default skip to permit initial authentication; `/auth/csrf` supplies the token
  bootstrap.
- `CORS_ORIGIN` is a comma-separated allowlist; `FRONTEND_URL` is used when the
  CORS list is empty. Production with no configured CORS origins blocks
  cross-site requests and logs a warning; production cross-site cookie
  configuration is validated separately.
- Rate limits default to global 1000 requests/15 minutes and auth 20/15 minutes.
  The auth-specific limit applies to login, refresh, logout, and account
  creation; routine reads such as nickname availability use only the global
  limit. `TRUST_PROXY` defaults false; forwarded client IPs are trusted only
  through the configured proxy allowlist in rate-limit configuration.
- Upload size/MIME and CDN URL constraints are applied by the upload/storage and
  validators; actual S3 account policy is external and cannot be verified from
  source.

Defaults are defined in `config.ts`, `auth/variables.ts`, `cors/variables.ts`,
`rate-limiter/variables.ts`, and upload service/schema modules. Recheck those
files when changing a setting.

## Implemented control boundaries

The code includes request schemas, body limits, XSS sanitization, centralized
errors, cookie auth, CSRF/origin checks, CORS, security headers, rate limiting,
role/status policies and signed upload flows. These are implementation
mechanisms, not evidence of a completed security review or production
configuration.

Logout expires the browser's access, refresh and CSRF cookies and revokes the
current persistent session. Authenticated requests consult that session, so
copied access tokens for the logged-out device are rejected on their next API
request. Refresh tokens are stored as hashes and rotated conditionally; see
[`backend/docs/security.md`](../../docs/security.md#sessions). Other-device
sessions are unaffected. Multi-instance lockout persistence, deployment proxy
topology, bucket policy, monitoring and operational secret rotation are not
established by this repository configuration.

## Safe local configuration

Use local untracked environment files and distinct development/test database
identities. Do not place real secrets in documentation, source control,
browser-exposed `VITE_*` values or command output. `bun run check:env:dev` and
`bun run check:env:test` inspect config/identity; they do not provision or
migrate a database.
