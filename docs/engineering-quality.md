# Engineering quality

NextPress relies on a small set of automated checks, a written set of source conventions and code review. The working principles for contributors and coding agents are in [AGENTS.md](../AGENTS.md#engineering-principles).

## Automated checks

| Risk                       | Check                                                                                                                                                                                      | Where it runs                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Formatting drift           | `npm run format:check` (Oxfmt)                                                                                                                                                             | CI; staged files are formatted by the pre-commit hook                      |
| Lint and framework rules   | `npm run lint` (root tooling and each workspace's ESLint configuration)                                                                                                                    | CI; staged files are linted by the pre-commit hook                         |
| Readability spacing        | `npm run lint:readability` (the repository readability checker, see the [readability reference](../.agents/skills/nextpress-readability/references/source-conventions.md))                 | Workspace lint and `lint:root`; staged source files in the pre-commit hook |
| Type errors                | `npm run typecheck` (strict TypeScript)                                                                                                                                                    | CI                                                                         |
| Behaviour regressions      | `npm test`, `npm run coverage` (Vitest and React Testing Library)                                                                                                                          | CI                                                                         |
| Repository tooling         | `npm run test:scripts`                                                                                                                                                                     | CI                                                                         |
| Schema and database safety | `npm run prisma:validate`, guarded PostgreSQL suites (`apps/api/scripts/b04-postgres.ts content` and `security`)                                                                           | CI                                                                         |
| API contract               | `npm run openapi:validate`                                                                                                                                                                 | Local and CI                                                               |
| Buildability               | `npm run build`                                                                                                                                                                            | CI                                                                         |
| Browser journeys           | Playwright groups (`npm run test:e2e` for `@smoke` and `@critical` on pull requests and pushes, `npm run test:e2e:functional` nightly, `npm run test:e2e:full` weekly and on version tags) | CI                                                                         |
| Vulnerable dependencies    | `npm audit --omit=dev`, `npm audit` for the full tree                                                                                                                                      | CI and the dependency audit workflow                                       |
| Code scanning              | CodeQL                                                                                                                                                                                     | CI                                                                         |

The lint configuration includes TypeScript, React Hooks, import ordering, braced control flow, the Next.js Core Web Vitals rules, React accessibility rules and a rejection of focused tests. Lint does not establish architectural quality, accessibility or security by itself.

## Review expectations

- Judge a module by its responsibilities and cohesion, not by its line count. Split code when it has separate responsibilities that can change or fail independently; keep it together when splitting only adds indirection.
- A bug fix includes a regression test that fails without the fix. Tests assert observable behaviour and the boundary contract, not private structure.
- Security-sensitive changes enforce authorization on the server, validate at the owning boundary, and test the denied case as well as the permitted one.
- UI changes are checked against WCAG 2.2 AA in the states they affect: keyboard operation, focus, labels and errors, and the relevant themes and locales.
- Database changes are verified against the guarded disposable database and the restricted runtime role. Never verify them only against mocks.
- Readability conventions apply to new, merged and substantially modified source. Passing the checker is necessary, not sufficient: review grouping and naming in the diff.

## Retired checks

The repository no longer runs a custom numeric structure gate (line, function and parameter thresholds with an approval baseline), a staged-snapshot pre-commit runner, or changed-file CI selection. The readability checker is retained because none of ESLint's core or supported stylistic rules reproduces its initializer and function-value boundaries exactly, and Oxfmt does not insert required blank lines. ESLint, formatting, type checking, the test suites and the full CI matrix cover the remaining risks.

## Source readability

The readability conventions, with their examples, are agent and contributor guidance rather than project documentation. They live in [the readability reference](../.agents/skills/nextpress-readability/references/source-conventions.md). The readability checker, its tests and the lint integration are part of the repository tooling described in [Automated checks](#automated-checks).
