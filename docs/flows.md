# Backend and full-stack flows

This guide describes the paths implemented in the current source. The frontend
is a separate repository; links to it are relative to the workspace checkout
when both repositories are adjacent.

## Authentication and browser requests

1. The frontend HTTP client sends `credentials: 'include'` by default. Its base
   URL is `VITE_API_URL` and should include the backend API prefix `/api/v1`.
2. Before an unsafe request, the client reads `csrf_token` from
   `document.cookie` and sends it as `x-csrf-token`. The server CSRF guard also
   validates Origin/Referer against configured origins. Safe methods are GET,
   HEAD and OPTIONS.
3. `GET /api/v1/auth/csrf` issues an initial CSRF cookie/token.
   `POST /api/v1/auth/login` validates credentials and sets the access, refresh
   and CSRF cookies. Access and refresh cookies are HttpOnly; the CSRF cookie is
   browser-readable for the header.
4. Login creates a device-specific PostgreSQL `Session` row and stores only a
   SHA-256 digest of the refresh JWT. The signed access/refresh JWTs carry that
   session UUID; access/refresh cookies are HttpOnly and CSRF remains readable.
5. Authenticated routers use `authPlugin`, which validates the access cookie,
   loads the user and confirms that its session is active before supplying the
   client ID, role and status to the route/use-case. Logout revokes only that
   session, so already copied access JWTs stop working immediately on the next
   authenticated request. Other device sessions are unaffected.
6. On eligible 401 responses, the frontend serializes same-tab refresh requests
   and uses the browser Web Lock `hello-poetry-auth-refresh` across tabs before
   calling `POST /api/v1/auth/refresh`; it then retries the original request
   once. A failed refresh clears client session state and publishes
   `userLoggedOut` for the current user. Login, refresh and logout do not
   recursively trigger refresh.
7. Refresh rotates the session's token hash with one conditional database
   update. A reused/expired/revoked token, or a concurrent request that lost the
   update, receives 401. Refresh expiration is seven days and slides on
   successful rotation. Banned users cannot refresh; their session is revoked.
   Suspended accounts retain authentication behavior, with write restrictions
   enforced by affected use-cases. Sessions older than 30 days past
   expiry/revocation are deleted opportunistically during login; there is no
   background scheduler.

Relevant code: backend
`generic-subdomains/authentication/adapters/auth-router.ts`, `auth-plugin.ts`,
`server-config/auth/config.ts`,
`generic-subdomains/utils/security/csrfPlugin.ts`; frontend
`core/utils/create-http-request/createHttpRequest.ts`,
`features/auth/adapters/authSessionPort.ts`, and
`app/bootstrap/registerApplicationDependencies.ts`.

## Creating and persisting a poem

1. The frontend create form validates its fields and calls the poems API
   mutation. With audio, poem creation and audio upload/association are separate
   steps; a poem can exist even if the later upload fails.
2. `POST /api/v1/poems` passes through the authenticated poems commands router
   and its request schema.
3. `createPoemFactory` checks author eligibility and dedication/mention user
   rules via policy and the users public contract. Missing status defaults to
   `draft`; a published poem by an admin/moderator is auto-approved, while a
   regular author's published poem enters `pending` moderation.
4. The use-case generates a slug and calls the command repository port. The
   Prisma repository maps application data to a `Poem` write and maps the
   selected database result back to the application model. Conflicting
   same-author slugs become a conflict error.
5. The API returns the created poem. The Prisma schema and migrations are under
   `generic-subdomains/persistance/prisma/`.

Reference implementation: `domains/poems-management/adapters/CommandsRouter.ts`,
`use-cases/commands/create-poem/execute.ts`, `Composition.ts`,
`infra/commands-repository/repository.ts`, and `ports/`.

## Notifications and events

The backend imports `domains/notifications/EventListeners.ts` during app
composition. Domains publish typed events to the in-process shared `eventBus`;
notification listeners call notification command services, which persist
notification rows and associated metadata. Current listeners include likes,
comments/replies, friend requests, friendships, poem dedications, mentions, and
moderation outcomes. Listener failures are logged and do not become a durable
queue; delivery/retry guarantees beyond the current process are not documented
or implemented here.

Poem creation itself is not described as a notification event in this flow. On
the frontend, the create form publishes a client-side `poemCreated` event for UI
state; that is separate from backend notification persistence.

## Boundaries and failure handling

Request schemas validate transport data; use-cases enforce business invariants;
repositories normalize Prisma outcomes; the central error plugin maps
application/domain errors to HTTP responses. Never infer authorization from the
frontend alone. For visibility-sensitive features, check the use-case policy,
Prisma visibility filters and output mapper together.

Saved-poem queries return only poems that remain published, approved and visible
to the requesting user. Collection queries retain the owner's own poems and
filter other poems to those that remain published, approved and visible.
Collection item writes verify the collection owner; adding another author's poem
also applies the poem visibility policy. These checks prevent stale
saved/collection records or guessed poem IDs from exposing private metadata.
