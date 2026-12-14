# HelloPoetry 1.0 release preparation

This folder contains release materials, not evidence that production is
configured or that the project has been legally approved. No deploy, migration,
commit, or push was performed as part of preparing these materials.

## Current candidate state

- Frontend and backend are on `master`; inspect the working trees before
  staging. Both contain pre-existing local changes, listed in the release report
  delivered with this candidate.
- Frontend production build, clean Bun install, type generation, static checks,
  unit tests, mocked E2E, and isolated integrated E2E passed in the current
  workspace. Backend static checks, build, unit tests, integration tests, and
  isolated integrated E2E passed.
- The backend production image builds from the tracked Dockerfile and lockfile.
  Its runtime command applies pending Prisma migrations before starting the API.
- No deployed production topology, secrets, domain, backup, restore, CDN, or
  monitoring setup was available for verification. Follow
  [the controlled deployment runbook](runbook.md) only after filling its
  provider-specific fields.
- The Zod advisory is temporarily accepted by the project owner on 2026-12-13,
  with mandatory review by 2027-01-12. See the recorded scope and controls in
  [the risk record](zod-risk-acceptance.md); this is not a declaration that the
  vulnerability is absent.
- The public-facing texts are draft templates and require owner and appropriate
  legal review: [public policy drafts](public-policy-drafts.md).
- There is no application-level invite/allowlist gate. Frontend-only Vercel
  Deployment Protection does not prevent direct requests to the separately
  hosted backend API. Beta access remains a release blocker until an approved
  control covers both surfaces; see [the runbook](runbook.md).

## Suggested commit order (do not stage with `git add -A`)

1. **Backend release documentation:** current local changes to
   `docs/deployment.md` and `src/server-config/README.md`, plus the new files in
   `docs/release/`.
2. **Frontend stale-chunk handling:** `src/main.tsx`, `vercel.json`, and
   `docs/deployment.md`.
3. **Frontend E2E reliability:** `playwright.config.ts`, `e2e/auth/helpers.ts`,
   `e2e/auth/sign-out.spec.ts`, `e2e/integrated/draft-resume.spec.ts`,
   `e2e/local-draft-recovery.spec.ts`, `e2e/perf/navigation.spec.ts`, and
   `e2e/perf/utils/measureRoute.ts`.

These are logical commit boundaries, not authorization to create commits.
Preserve the existing untracked frontend `test-results/` directory and do not
include it. Review every staged diff before any future commit.

## Version-control and artifact notes

- The app source, Bun lockfiles, CI workflows, Vercel configuration, font WOFF2
  files, backend Dockerfile, Prisma schema and migrations, and disposable E2E
  Compose files are tracked.
- `frontend/test-results/` is currently untracked. It contains local Playwright
  output and must not be staged. `node_modules/`, `dist/`, and local `.env*`
  files are ignored. No tracked environment file, private key, or conventional
  secrets file was found by the filename scan; this is not a guarantee that
  arbitrary text is secret-free.
- The frontend already tracks 95 files under `artifacts/` from earlier
  visual/performance work. They are unchanged in this release diff and are not
  in Vite's `dist/` output. Do not add new local screenshots, traces, or
  reports. The Vercel output directory is Vite's `dist/`.
- `bun.lock` and Bun scripts are the verified package/install path used by CI.
  Root `package-lock.json` files are also tracked, but their root dependency
  specs differ from the manifests; do not use npm installation for this
  candidate. Regenerating or removing those lockfiles is a separate owner
  decision and was not done here.

## Integrated test count

The current integrated Playwright profile has 15 top-level `test()` cases in 11
spec files, and the last disposable run passed all 15. The local E2E diff
changes recovery behavior assertions in the existing draft-resume case: it now
verifies that navigating away does not display the old browser dialog and that
the meaningful recovery copy can be restored. It does not delete or skip a
top-level test. The standalone `poem-owner-delete.spec.ts` remains present. The
integrated Playwright config was not changed; only the default mocked profile
excludes `e2e/integrated/**`, so the integrated runner remains separate. No
integrated test declaration was removed in the current diff.

## Owner decisions before public launch

1. Review the accepted Zod record by 2027-01-12 and earlier if evidence of
   additional exposure appears.
2. Supply legal/operator identity, privacy contact, support channel, service
   territories, retention periods, subprocessors and account/data deletion
   process; then review the draft policies.
3. Select and verify beta access enforcement for both frontend and API.
4. Confirm hosting providers, production domain/origins, PostgreSQL and object
   storage/CDN, proxy addresses, secrets delivery, backup/restore and
   monitoring.
5. Name the release operator and approver for database migration and
   rollback/cutover.
