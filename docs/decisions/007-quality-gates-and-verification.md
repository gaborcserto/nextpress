# ADR-007: Quality gates and verification layers

- Status: Accepted
- Date: 2026-12-12

This record describes the current, repository-evidenced gate structure and the ENG-01 assessment of it. It does not reconstruct the original reasons for each tool choice.

## Context

NextPress is developed largely by coding agents across three applications and shared packages. Written guidance alone does not guarantee consistent formatting, imports, control-flow style, test hygiene or contract coverage, while full-repository checks on every change are slow. Earlier CI-01 and CI-OPT-01 work reduced CI time without removing validation.

## Decision

Enforce deterministic rules with tools, in layers, and keep judgment-based quality in documented review:

| Layer           | Current mechanism                                                                                                                                                                                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Layout          | Root Oxfmt (`.oxfmtrc.json`) through `npm run format:changed` and `npm run format:check`.                                                                                                                                                                                                          |
| Lint            | Shared flat ESLint in `packages/eslint-config` (braces, import order, type imports, no explicit `any`, React Hooks, Next.js Core Web Vitals, focused-test ban); root tooling lint with `--max-warnings 0`.                                                                                         |
| Structure       | `scripts/readability-core.mjs` checks structural blank lines; it runs in workspace lint and `npm run lint:readability`.                                                                                                                                                                            |
| Types           | Strict `tsconfig.base.json` and per-workspace `typecheck`.                                                                                                                                                                                                                                         |
| Behavior        | Vitest per workspace; guarded disposable PostgreSQL rehearsals for database behavior; Playwright for browser journeys.                                                                                                                                                                             |
| Contracts       | `npm run openapi:validate` checks the OpenAPI document and route-method coverage.                                                                                                                                                                                                                  |
| Pre-commit      | Husky runs the readability tests, lint-staged formatting/lint/readability on the staged snapshot, then affected unit tests.                                                                                                                                                                        |
| CI              | Affected-workspace selection with a conservative full fallback, formatting, tooling tests, lint, typecheck, coverage, builds, guarded integration rehearsals, agent-resource validation, production `npm audit`, CodeQL and Dependabot; the `Quality Gates` job aggregates the applicable results. |
| Agent resources | `npm run agents:validate` checks skill metadata, registry completeness, local links and referenced npm scripts.                                                                                                                                                                                    |

Size and complexity are review signals in the readability conventions, not blocking limits. A rule becomes blocking only when it is deterministic, its existing violations are resolved or explicitly scoped, and it has a regression test where its configuration is non-trivial.

## Alternatives

- **Oxlint for size and depth limits** (used in the reference Weather App): adds a second linter to the toolchain. ESLint already provides `max-lines` and `max-depth`; the measured NextPress baseline (21 files above 500 counted lines, 14 nesting sites deeper than 4) would require broad refactoring before a blocking limit, so neither linter is adopted for this now.
- **Blocking `@typescript-eslint/no-non-null-assertion`:** 48 existing sites, 4 in production source. Deferred to a scoped remediation milestone instead of a suppression baseline.
- **Type-aware linting:** deferred until its runtime cost is measured (audit finding BASE-011).

## Consequences

- Tools catch deterministic regressions early; cohesion, responsibility and test sufficiency still need contextual review, which the agent skills require.
- Changed-file verification is fast but scoped; aggregate and release verification remain explicit steps.
- New rules require an impact measurement first, so the repository never sits in a failing baseline.
