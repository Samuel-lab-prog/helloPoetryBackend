# HelloPoetry 1.0 release preparation

This folder contains release materials. Deployment approval, production
configuration and legal review remain separate owner decisions.

## Validation

Run the repository's static checks, unit tests and build before a release. The
frontend's default Playwright profile uses a local preview and generally mocks
the API. Integrated E2E and backend integration tests require an explicitly
confirmed disposable database and can apply migrations. See
[backend testing](../testing.md) and
[frontend testing](../../../frontend/docs/testing.md).

The December 2026 audit verified clean Bun installs, static checks, unit tests
and production builds for both repositories. The frontend navigation test now
waits for the accessible search textbox on Home and Poets. Check the latest CI
runs for the current commit. Earlier isolated integrated tests passed, but were
not rerun in that audit.

## Security and operations

- An old backend `.env` in public Git history contained database credentials and
  a JWT secret. They differ from the local production configuration checked
  during the audit. Confirm revocation or rotation with the relevant providers
  and review access logs. Disuse alone does not establish revocation. Consider
  history cleanup with the consequences described in the
  [GitHub guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).
- The [Zod record](zod-risk-acceptance.md) describes the current CLI override
  and its review needs.
- Review the [public policy drafts](public-policy-drafts.md) and supply the
  operator details before publishing them as policies.
- Confirm production backups, restore drills, monitoring, secret delivery and
  rollback with the release operator. Follow the
  [controlled deployment runbook](runbook.md).
- If a restricted beta is required, enforce access on both the frontend and API.
  Frontend hosting protection alone does not protect the API. The application
  has no invite allowlist gate.

## Repository and artifact notes

- Use the frozen Bun lockfiles for installation. The tracked `package-lock.json`
  files differ from the manifests and are not the verified installation path.
- Keep local `.env` files, `node_modules/`, `dist/` and Playwright
  `test-results/` out of commits. Review staged changes before committing.
- The repositories are separate. Coordinate API contract changes and deployment
  order across them.
