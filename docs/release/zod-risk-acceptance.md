# Zod and Chakra CLI risk record

## Previous decision

On 2026-12-13 the owner temporarily accepted advisory `GHSA-mrhx-c7xc-m3w5` for
the frontend development dependency `@chakra-ui/cli@3.30.0` through
`zod@3.25.76`. The recorded mandatory review date was 2027-01-12. This
acceptance covered development and CI theme generation.

## Current state

The frontend now pins `@chakra-ui/cli@3.38.0` and overrides its Zod 3 dependency
with Zod 4.6.7. The CLI declares Zod `^3.25.76`, so the override is outside its
supported major range. A clean frozen Bun install, theme type generation and
production build succeeded during the December 2026 audit. `bun audit` reported
no vulnerabilities for the installed lockfile. These checks establish
compatibility for the tested generation command, without establishing
compatibility for all CLI commands.

## Follow-up

- Keep the frozen lockfile and validate `bun run generate` when updating the CLI
  or Zod.
- Avoid passing untrusted input to the CLI. Prefer a compatible upstream
  dependency when available.
- Review this record by 2027-01-12 and record the outcome. Reassess sooner if
  new advisories or compatibility failures appear. The previous acceptance does
  not cover newly discovered exposure.
