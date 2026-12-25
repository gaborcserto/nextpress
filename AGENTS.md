# NextPress agent guide

Repository-level guidance for coding agents. Explicit user instructions take precedence. Product direction and phase plan are in the [documentation index](docs/README.md) and [roadmap](docs/roadmap.md). E-commerce, multisite and page-builder extensions are outside the first release.

## Repository map

NextPress is an npm workspace monorepo run with Turborepo (npm `12.2.2`, Node 24).

- `apps/web`: public Next.js application.
- `apps/api`: authoritative Next.js backend: Better Auth, Route Handlers, Zod validation, services and repositories, OpenAPI.
- `apps/admin`: authenticated administration UI. It calls the API through same-origin forwarding.
- `packages/db`: Prisma schema, migrations, seed logic and the generated client integration.
- `packages/shared`: TypeScript contracts and helpers used by more than one workspace.
- `packages/media-ui`: client media overlay primitives shared by Admin and Public Web.
- `packages/eslint-config`: shared flat ESLint configuration.

Keep code in its owning workspace. Add to `packages/shared` only when more than one workspace needs the same contract. An Admin pattern is not automatically a public-frontend pattern.

## Agent resources

`.agents/README.md` indexes the repository skills and workflows. Read the readability skill before any maintained source edit, the verification skill to choose and report checks, and the testing skill for test design. Add the implementation skill for the area you change: React, API contracts, security, accessibility, frontend design, performance, or CI performance. Workflows: `.agents/workflows/change.md` for features, fixes and refactors; `review.md` for review-only work; `execution.md` for complex or long-running tasks; `dependency-update.md` for dependency changes.

## Commands

Run from the repository root unless a workspace is targeted.

- `npm run dev`, `dev:web` (49100), `dev:admin` (49101), `dev:api` (49102): development servers.
- `npm run build`, `npm run typecheck`, `npm run test`, `npm run coverage`: Turbo tasks across workspaces.
- `npm run lint` (root tooling plus every workspace), `npm run lint:readability`, `npm run lint:fix`.
- `npm run format` and `npm run format:check`: Oxfmt over the repository. Format explicit files with `npx oxfmt --write <paths>` when unrelated edits exist.
- `npm run test:scripts`: tests for the repository scripts.
- `npm run openapi:validate`: OpenAPI document and route coverage.
- `npm run prisma:generate`, `prisma:validate`, `prisma:migrate` (only when a migration is required), `db:target`, `db:migration-target`.
- `npm run test:e2e[:smoke|:critical|:functional|:responsive|:visual|:cross-browser|:full]`: Playwright groups through `scripts/e2e.mjs`.

Narrow checks: `npm --workspace <api|admin|web|db|shared|media-ui> run <lint|test|typecheck>`.

## Working rules

- Inspect the repository before changing it: `git status`, the relevant diff, owning files, callers, scripts and configuration. Search for an existing component, schema, service or type before adding one. Do not invent APIs, routes, fields, environment variables or results.
- Preserve existing staged, unstaged and untracked work. Do not reset, restore, stash, overwrite or stage it. Build on it.
- Keep changes in scope. Fix confirmed defects the task introduces or touches. Report larger opportunities separately.
- Do not commit or push unless the user asks. Do not push without explicit user approval, and do not rewrite Git history without explicit user approval. When an authorized history rewrite requires a force push, use `git push --force-with-lease`, never `--force`.
- Git commit messages are a concise, single-line Conventional Commit subject, preferably 50–60 characters and never longer than 72. Add no commit body unless the user explicitly asks for one. Never add `Co-authored-by` trailers or AI attribution.
- Diagnose failures from their output. Do not suppress checks, weaken assertions, add retries or sleeps to hide a defect, or lower compiler and lint settings.
- Verify with fresh, proportionate checks after the final edit. Report the exact commands, the observed results and any check that was not run, with the reason.
- Never print, log or commit secrets. Keep real `.env` files out of Git and update only the `.env.example` templates when a variable is documented.

## Engineering principles

Apply SRP, KISS, YAGNI and DRY pragmatically.

- Prefer cohesive modules with local reasoning over fragments. Keep a helper, type or component separate only when it has its own responsibility, state, boundary or test. Do not create one-use wrappers, forwarding layers, `utils` dumping grounds or speculative abstractions.
- Longer files and functions are acceptable when they remain understandable. Do not split code solely to satisfy a size.
- Prefer the platform and existing dependencies. Add a dependency only when the task needs it and the benefit justifies its maintenance and security cost.
- Comments explain why a non-obvious decision exists. Do not narrate obvious code. Avoid decorative emoji in code, configuration and logs.
- Keep names descriptive and consistent with the owning workspace.

## Source readability

The conventions are part of the codebase standard. Their full text, with examples, is in [the readability reference](.agents/skills/nextpress-readability/references/source-conventions.md). Apply them to new, merged, simplified and touched source. Do not reformat unrelated code.

- Separate distinct stages with blank lines. Use exactly one blank line before a `return`, around `if`, loop, `switch` and `try` statements, between independent functions, methods and function-valued declarations, and between multiline or computed initializers and the next operation. The readability checker enforces the mechanical cases.
- Always use braces for control-flow bodies. Prefer early returns and keep `else` only where it reads better.
- Keep import groups in order: packages, then app aliases, then relatives, with one blank line between groups.
- Use relative imports inside a feature and explicit public entry points across boundaries. Do not add barrels just to shorten paths.
- Keep a leading comment with the statement it describes, and a trailing comment with the statement before it.
- Check with `npm run lint:readability` (or `node scripts/readability.mjs --files <paths>`). `node scripts/readability.mjs --write --files <paths>` inserts the missing blank lines; then run Oxfmt. Review the diff afterwards, because the checker cannot judge grouping or naming.

## TypeScript and data flow

- Keep the strict TypeScript baseline (`tsconfig.base.json`). Avoid `any`, `@ts-ignore`, unnecessary `as` casts and non-null assertions. Narrow `unknown` at boundaries.
- Reuse existing types and Zod schemas rather than duplicating them. Infer types from schemas and Prisma where that is clearer.
- Treat request bodies, query parameters, path values, headers, cookies, uploads, rich content and external responses as untrusted. Validate them at the owning API boundary with the existing Zod helpers and error contract.
- Keep client and server code separate in Next.js. Never import server-only database, secret or authentication code into a Client Component.
- Prefer Server Components. Add `"use client"` only for state, effects, event handlers or browser APIs, and keep the boundary narrow. Derive render output from props and state rather than synchronising state through effects. Pass only serialisable, minimal props across the boundary.

## API and persistence

- Route Handlers own validation and authorization. Enforce authorization on the server for every protected operation, using the existing helpers (`withAuth`, role checks). Hidden UI controls and client-provided roles are not a boundary.
- Use explicit Prisma `where` clauses and allowlisted fields. Never spread request payloads into `create` or `update`.
- Validation does not replace authorization, database constraints, transactions, rate limits or body limits. Keep those protections and their ordering.
- Return stable, minimal errors. Do not expose stack traces, SQL, credentials or internal state.
- Keep OpenAPI accurate. A change to a route's behavior, request or response updates `apps/api/src/lib/api/openapi*.ts` and its tests.
- `/api/post` and `/api/pages` are separate public contracts. Do not unify them without an explicit contract decision.
- Preserve rich-content and URL sanitization. Never inject raw HTML.

## Database

- Do not edit generated Prisma output. Change the schema or migrations only when the task requires it, and then run the Prisma workflow in [development](docs/development.md).
- The runtime role never owns migrations, DDL or `_prisma_migrations`. Verify the runtime and migrator targets separately (`npm run db:target`, `npm run db:migration-target`).
- Never reset, drop or delete existing data without explicit approval.
- Disposable Docker test databases use the guarded runners. Give each run its own ownership labels, loopback bindings and isolated data. Clean up only the containers, networks and volumes the run created, after verifying the Docker context. Never prune Docker or clean up by name prefix.

## Security

- Authentication (Better Auth, sessions) and authorization are separate concerns. Keep the existing session cookie attributes and trusted-origin checks. Do not widen trusted origins.
- Keep bounded body reads and resource limits on uploads, image decoding and expensive work.
- Outgoing requests go only to configured origins. Reject redirects to other origins and private or loopback addresses unless explicitly configured, and apply timeouts and size limits.
- Log no credentials, tokens, cookies or database URLs.
- Do not redesign authentication or authorization inside an unrelated task. Flag broader security issues for a dedicated change.

## UI and accessibility

The target for Admin and Public Web is WCAG 2.2 AA across presets, light and dark themes, English and Hungarian, and responsive layouts. Automated results (WAVE, axe, ESLint) support this target but do not establish conformance.

- Use semantic HTML and the owning application's primitives before adding markup or components.
- Every control has an accessible name. Icon-only controls are labelled; decorative icons are hidden from assistive technology.
- Form fields have associated labels, help and errors, with `aria-invalid` and `aria-describedby`. Errors are announced once through the existing live region.
- Dialogs, menus and lightboxes move focus in, contain it while modal, close on Escape and return focus. Keep visible focus. Do not convey state by colour alone. Respect reduced motion.
- Keep translated strings in the localization catalogues and check long Hungarian labels.
- Admin styling follows `apps/admin` conventions; Public Web rendering, caching and SEO follow `apps/web`. Do not infer one from the other.

## Testing

- Add or update tests when behaviour changes. A bug fix needs a regression test that fails for the original defect.
- Test the cheapest level that proves the contract: pure logic directly, React through React Testing Library with accessible queries, route behaviour through exported handlers with mocked boundaries, and database behaviour through the guarded PostgreSQL suites.
- Each test protects one identifiable regression and states the guarantee in its name. Assert observable outcomes (accessible text, HTTP contracts, server-confirmed state), not internal calls, unless the call is a boundary contract.
- Await specific completion signals. Use fake timers for clock-driven behaviour. Restore mocks, timers, globals and environment in `finally` or `afterEach`.
- Do not delete or weaken a meaningful test to make a change pass. Coverage percentages and test counts are not targets.
- E2E tests cover critical journeys through the assembled application. Functional, visual, accessibility and cross-browser coverage is preserved, and style-only assertions belong in component tests.

## Documentation placement

- `docs/` holds approved architecture, development and deployment guidance, the design system, the feature list and the roadmap. Keep it aligned with verified behaviour. Never include credentials, machine-specific paths or environment-specific identifiers.
- `.notes/` (ignored) holds audits, investigations, plans and records. `.references/` (ignored) holds external material. Never publish either by copying it into tracked docs.
- `scripts/` holds executable repository tooling. Keep it small and tested.

## Verification

Choose checks for the scope of the change.

- Formatting: `npm run format:check`, and `npm run format` (or `npx oxfmt --write <paths>`) for task-owned files.
- Source or configuration: the owning workspace's `lint` and `typecheck`, plus its tests. Root `npm run lint` when root tooling or several workspaces change.
- Builds, coverage and the full E2E suite are for release-scope changes, shared configuration with broad impact, or when explicitly requested.
- Documentation only: formatting, reference checks and `git diff --check`.
- Always review `git status` and `git diff` before reporting completion, and confirm that only intended files changed.

The pre-commit hook runs lint-staged: formatting, the readability checker and ESLint on staged files. Do not bypass hooks with `--no-verify`.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
