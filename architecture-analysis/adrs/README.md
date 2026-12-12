# Backend architecture decisions

The ADR files preserve decisions and their rationale. Their `Accepted` status
means the decision was recorded as accepted on the date shown in the ADR; it
does **not** prove a CI job enforces it. Current behavior and working rules are
in [`backend/docs/architecture.md`](../../docs/architecture.md). Available local
checks and their exact scopes are in
[`backend/docs/testing.md`](../../docs/testing.md).

## Current enforcement and status

| Decision                                                                                                   | Recorded status | Current implementation/enforcement status                                                 |
| ---------------------------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------- |
| [01.001 Domain-oriented structure](01-structure-and-bounds/01.001-domain-structure.md)                     | Accepted        | Current code is organized into business and generic subdomains.                           |
| [01.002 Fan-out thresholds](01-structure-and-bounds/01.002-fanout-limits.md)                               | Accepted        | Metric classification is a signal; do not infer a merge gate from the ADR.                |
| [01.003 Change-amplification thresholds](01-structure-and-bounds/01.003-change-amplification.md)           | Accepted        | Metric intent recorded; CI enforcement not verified in this checkout.                     |
| [01.004 Domain-size thresholds](01-structure-and-bounds/01.004-domain-size.md)                             | Accepted        | Metric intent recorded; local architecture check blocks explicit rules, not every metric. |
| [01.005 Distance-from-main thresholds](01-structure-and-bounds/01.005-mainseq-dist.md)                     | Accepted        | Metric intent recorded; CI enforcement not verified.                                      |
| [01.006 Mandatory domain folders](01-structure-and-bounds/01.006-mandatory-domain-folders.md)              | Accepted        | Structural rules are checked locally.                                                     |
| [02.001 Orchestration boundaries](02-dependencies-and-isolation/02.001-entry-points.md)                    | Accepted        | Current dependency rules are checked locally.                                             |
| [02.002 Domain isolation](02-dependencies-and-isolation/02.002-domain-isolation.md)                        | Accepted        | Current dependency rules are checked locally.                                             |
| [02.003 No cross-domain calls](02-dependencies-and-isolation/02.003-no-cross-domain-calls.md)              | Accepted        | Public-contract boundary is documented and checked.                                       |
| [02.004 Valid namespaces](02-dependencies-and-isolation/02.004-no-invalid-namespace.md)                    | Accepted        | Current import namespace rules are checked locally.                                       |
| [02.005 No source files at root](02-dependencies-and-isolation/02.005-no-src-code-at-root.md)              | Accepted        | Current structure is checked locally.                                                     |
| [02.006 Directional dependencies](02-dependencies-and-isolation/02.006-directional-deps.md)                | Accepted        | Port/adapters direction is checked locally.                                               |
| [02.007 No circular dependencies](02-dependencies-and-isolation/02.007-circular-deps.md)                   | Accepted        | Checked at configured dependency-cruiser severity.                                        |
| [03.001 Use-case tests](03-tests-and-quality/03.001-usecase-tests.md)                                      | Accepted        | Current architecture check verifies use-case test files.                                  |
| [03.002 Domain testability](03-tests-and-quality/03.002-domain-tests.md)                                   | Accepted        | Coverage thresholds are recorded metrics/policy; CI enforcement not verified here.        |
| [04.001 Lint](04-tooling-and-enforcement/04.001-linting.md)                                                | Accepted        | Local lint script exists; CI workflow not found in checkout.                              |
| [04.002 Formatting](04-tooling-and-enforcement/04.002-formatting.md)                                       | Accepted        | Local Prettier check exists; CI workflow not found in checkout.                           |
| [04.003 Reproducible build](04-tooling-and-enforcement/04.003-build.md)                                    | Accepted        | Build script exists; deterministic CI gate not verified.                                  |
| [04.004 CI gatekeeper](04-tooling-and-enforcement/04.004-ci-as-gatekeeper.md)                              | Accepted        | Policy decision; workflow and branch protection are not confirmed in this checkout.       |
| [04.005 Private use-case dependencies](04-tooling-and-enforcement/04.005-use-case-dependencies-private.md) | Accepted        | Checked locally.                                                                          |
| [04.006 Factory signature](04-tooling-and-enforcement/04.006-use-case-factories-single-signature.md)       | Accepted        | Checked locally.                                                                          |
| [04.007 Domain error alias](04-tooling-and-enforcement/04.007-use-case-errors-from-domain-error-alias.md)  | Accepted        | Checked locally.                                                                          |
| [04.008 Kebab-case use-case folders](04-tooling-and-enforcement/04.008-use-case-folders-use-kebab-case.md) | Accepted        | Checked locally.                                                                          |
| [05.001 Architecture metrics](05-metrics-and-governance/05.001-arch-metrics.md)                            | Accepted        | Metrics are informational unless a local rule explicitly blocks.                          |

“Checked locally” refers to the current `check:architecture` implementation and
does not make a claim about remote CI. The full set of executable checks is
described in `docs/testing.md`.

## Category indexes

- [Structure and bounds](01-structure-and-bounds/README.md)
- [Dependencies and isolation](02-dependencies-and-isolation/README.md)
- [Tests and quality](03-tests-and-quality/README.md)
- [Tooling and enforcement](04-tooling-and-enforcement/README.md)
- [Metrics and governance](05-metrics-and-governance/README.md)

## Updating decisions

Do not silently rewrite an accepted ADR. When a decision changes, add a
superseding ADR or update the decision with an explicit supersession date and
link, then update the current architecture guide and executable rule where
applicable. Proposed choices must be labeled `Proposed` and must not be
described as current behavior.
