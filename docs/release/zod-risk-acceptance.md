# Accepted temporary risk — Zod through Chakra CLI

**Status: accepted temporarily by the project owner.** This is not a declaration
that the dependency is vulnerability-free or that the residual risk is absent.

- Decision: `ACCEPT TEMPORARILY`
- Decision date: 2026-12-13
- Mandatory review date: 2027-01-12
- Approval: responsible person for the HelloPoetry project (as stated in the
  release authorization dated 2026-12-13)

## Finding

- Advisory: `GHSA-mrhx-c7xc-m3w5`, high severity; upstream fixed boundary is Zod
  4.6.6. The issue describes memory exhaustion when validating oversized
  constrained collections.
- Locked vulnerable package: `zod@3.25.76`.
- Dependency path in the frontend lockfile: root dev dependency
  `@chakra-ui/cli@3.30.0` → `zod@^3.25.76` → `zod@3.25.76`.
- The frontend application itself declares Zod 4 and the current Bun lock
  resolves patched Zod 4 versions for application/build consumers. The backend
  production image's production-only install contains neither `@chakra-ui/cli`
  nor Zod.
- `@chakra-ui/cli` 3.30.0 is invoked by `bun run generate` to generate Chakra
  theme typings. The frontend GitHub Actions workflow runs that command after
  installing the complete development dependency graph. The advisory dependency
  is therefore present on developer machines, in the type-generation step and in
  CI; it is not a backend runtime dependency.
- `@chakra-ui/cli` is a development dependency, not a frontend runtime import.
  It is not imported from `src/`; Vite bundles the application from that source
  and produces the deployable `dist/` assets. The vulnerable CLI/Zod 3
  implementation is not part of the published frontend assets. The production
  build does include the app's Zod 4 code where used.

## Update and mitigation assessment

The latest registry version checked for this preparation is
`@chakra-ui/cli@3.38.0`; its published dependency metadata still requires
`zod@^3.25.76`. Updating only the CLI therefore does not remove the vulnerable
Zod 3 package. Forcing a Zod 4 override would violate the CLI's declared major
range and has not been shown compatible. No safe compatible fix was confirmed.

## Acceptance scope and controls

The accepted scope is limited to the frontend developer, theme-type-generation,
and CI build environments. No presence was identified in the frontend published
assets or backend production runtime. The acceptance does not extend to newly
discovered runtime exposure.

Required controls:

- Use the frozen Bun lockfile for installation and builds.
- Run build tools only against trusted, reviewed source.
- Do not pass untrusted input to the Chakra CLI.
- Review compatible Chakra CLI and Zod updates; do not force an incompatible
  major override.
- Reassess immediately if evidence indicates additional exposure.
- Reopen this record no later than 2027-01-12 and record the outcome.

The acceptance expires for review on 2027-01-12; continued acceptance after that
date requires a new explicit decision by the project owner. Do not suppress the
audit finding.
