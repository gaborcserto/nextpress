# NextPress agent guide

This file is the repository-level source of truth for coding agents. Read it before changing files. Explicit user instructions take precedence; then this file; then the applicable [workflows and skills](.agents/README.md), which add detail but cannot weaken a rule stated here. Identify the applicable skills in that registry before implementation and read their bodies; discovery metadata alone does not apply a skill, and reading guidance is not evidence that the work satisfies it.

NextPress targets a secure, performant, accessible and maintainable CMS for blogs and simple websites. Product direction, implementation status and the phase plan are in the [documentation index](docs/README.md) and [roadmap](docs/roadmap.md). E-commerce, multisite and page-builder extensions are outside the first release.

## Execution contract

Every task, including long or multi-stage work, follows these rules:

1. Inspect the actual repository first: `git status`, the relevant diff, target files, callers, scripts and configuration. Do not invent APIs, routes, fields, environment variables, dependencies, paths or results.
2. Execute authorized work. A plan, comparison or progress report is not a deliverable when implementation was requested; do not stop after investigation or planning.
3. Break large tasks into cohesive, independently verifiable stages and continue autonomously between them. Resolve routine in-scope choices without approval pauses. Follow the [execution workflow](.agents/workflows/execution.md) for checkpoints and recovery.
4. Track every long-running command, server and container you start to an observed exit status, and collect its actual output. A responsive slow process is not a blocker.
5. Diagnose failures instead of abandoning work: read the error, correct the cause and retry with bounded, evidence-driven attempts. After two unsuccessful targeted repairs, reassess the cause rather than repeating the command. A failed command, large file, long verification run or temporary difficulty is not by itself a reason to stop; continue independent work meanwhile.
6. Preserve existing staged, unstaged and untracked user work. It is expected context, not a blocker: build on it; never reset, restore, stash or overwrite it.
7. Keep changes within the requested scope. Avoid unrelated refactoring, but correct confirmed defects that the task introduces or materially worsens.
8. Run fresh, proportionate verification after the final edit. Cached or earlier results count only while their inputs are unchanged, and must be reported as reused.
9. Report concrete evidence: exact commands, observed results, skipped checks and their reasons.
10. Stop only when acceptance criteria are met, the user stops the work, a genuine blocker needs user input or authorization, or a hard execution limit intervenes. Report a genuine blocker with the attempted recovery and the required action.
11. Never claim completion while acceptance criteria remain unmet; report the work as partial and list what remains.

## Repository map

NextPress is an npm workspace monorepo run with Turborepo:

- `apps/web`: public-facing Next.js application.
- `apps/api`: authoritative Node.js Next.js backend, Better Auth, API routes, validation, services and repositories.
- `apps/admin`: authenticated administration UI consuming the API through same-origin HTTP forwarding.
- `packages/db`: Prisma schema, generated client integration, migrations, seed logic, and database package code.
- `packages/shared`: genuinely cross-workspace TypeScript exports.
- `packages/media-ui`: focused client media overlay primitives used by Admin and Public Web; not a general UI package.
- `packages/eslint-config`: shared flat ESLint configuration for the Next.js applications.

All three applications are first-class. Keep code in its owning workspace, and do not assume that an admin pattern also belongs in the public application. Add to `packages/shared` only when more than one workspace needs the same abstraction.

Admin-specific: keep admin UI organized with the existing `src/components`, `src/ui`, `src/lib`, and `src/app/api` split. API validation commonly lives in `apps/api/src/lib/validation`; follow a nearby implementation before adding another location.

Apply the responsibility-based structural conventions in [.agents/skills/nextpress-readability/references/source-conventions.md](.agents/skills/nextpress-readability/references/source-conventions.md) to new code and substantially modified modules. During dedicated structural reviews or refactors, evaluate in-scope existing code by its actual responsibilities; legacy structure is not exempt. Keep ordinary feature changes scoped to directly related structural corrections. React work also follows [.agents/skills/nextpress-react/SKILL.md](.agents/skills/nextpress-react/SKILL.md).

The database package owns `packages/db/prisma/schema.prisma`, migrations, seed logic, and the Prisma client. Do not edit generated output. Do not change the schema or migrations unless the task explicitly requires a database change and includes the appropriate Prisma workflow.

For local editorial database migrations, Prisma CLI reads the dedicated ignored `packages/db/.env.migrator` configuration; keep the API runtime URL in `apps/api/.env` on `nextpress_dev_api`. Verify runtime and migration targets separately with `npm run db:target` and `npm run db:migration-target` before deployment. Never grant the runtime role access to `_prisma_migrations` or deploy as the local provisioner. See `docs/development.md` for credential setup and recovery.

## Documentation placement

- `docs/` records approved architecture, development, operational guidance and the roadmap. Keep it aligned with verified behavior: update feature status after implementation is completed and tested, roadmap phases when completed or reprioritized, and development/deployment guidance when commands or configuration change. Record enduring architectural constraints in the appropriate canonical documentation, especially `docs/architecture.md`, `docs/deployment.md` and `docs/design-system.md`; never invent a historical rationale or date. Future public-facing product documentation also belongs in `docs/`, clearly separated from internal engineering guidance.
- Private audits, security findings, investigations, research, plans, checkpoints and implementation records belong under ignored `.notes/`; external supporting material belongs in ignored `.references/`. Never publish either by copying it into tracked docs.
- `.agents/` contains maintained agent instructions, skills and workflows; `scripts/` contains executable development and repository maintenance utilities.
- Keep documentation proportionate; trivial edits need no doc churn. Never include credentials, machine-specific private paths or environment-specific identifiers in tracked docs.

## Native-first development

Before implementing custom functionality or adding a dependency, check the installed Next.js, React, Node.js and modern Web Platform capabilities against version-specific official documentation, and verify package/runtime facts against manifests, lockfiles and local types. Prefer stable, officially supported capabilities that meet functional, architectural, security, accessibility and performance requirements. Add dependencies only with evidence of incremental value and fit with the owning workspace. Keep custom code where domain behavior, security, portability or missing capabilities justify it. Avoid speculative abstractions and experimental APIs for convenience.

Preserve API, Admin and Public Web boundaries and self-hosted operation without Vercel, a CDN or a cloud provider. Document significant deviations from native capabilities.

API Route Handlers own authoritative validation of untrusted inputs and server-side authorization. Keep each schema with its owning boundary; share only actual cross-workspace contracts. Document behavior changes in OpenAPI and preserve stable error contracts. Validation does not replace authentication, authorization, database constraints, transactions, rate limits or body/resource limits.

## Grounded implementation

Before implementing, search for existing components, services, validation schemas, repository methods, route handlers and shared types. Follow an existing good pattern when it fits; if the pattern is unsafe, obsolete, incorrectly typed or inconsistent, fix the underlying issue rather than copying it. Prefer a small, direct change with readable control flow. Avoid speculative refactors and cross-package coupling. Preserve existing behavior unless the task intentionally changes it, and make that behavior change explicit in tests and the final report.

## TypeScript and data flow

- Preserve the strict TypeScript baseline in `tsconfig.base.json`; never weaken compiler or ESLint settings to make a change compile.
- Prefer domain types, inferred types where readable, schema-derived types, Prisma-generated types, and library-provided types.
- Narrow `unknown` at boundaries. Avoid `any`, unsafe casts, unnecessary `as`, `@ts-ignore`, and unnecessary non-null assertions.
- Reuse existing types and schemas instead of duplicating interfaces or validation rules.
- Treat request bodies, query parameters, form values, URL values, uploaded content, and external responses as untrusted. Validate them at the appropriate boundary; use the existing Zod validation and error-handling patterns in API where applicable.
- Keep client and server responsibilities clear in Next.js. Do not import server-only database, secret, or authentication code into client components.

## Security

- Authentication and authorization are different responsibilities. Enforce authorization on the server for every protected operation.
- API-specific: preserve the existing Better Auth/session boundaries and reuse server auth helpers such as `withAuth` and role checks rather than relying on hidden UI controls or client-provided roles.
- Never expose secrets, credentials, tokens, session secrets, OAuth secrets, database URLs, or other sensitive environment values to client code or logs. Keep real `.env` files out of Git; update only `.env.example` when documenting required variables.
- Use safe Prisma operations with explicit `where` clauses and allowlisted fields. Never blindly spread request payloads into database create or update calls.
- Return stable, minimal client-facing errors. Do not expose stack traces, SQL details, credentials, or unnecessary internal state.
- Preserve existing input sanitization for rich content and URLs. Do not bypass it for convenience.
- Do not redesign authentication or authorization as part of an unrelated task; flag broader security issues for a dedicated change. Use the [security skill](.agents/skills/nextpress-security/SKILL.md) for security-sensitive changes and reviews.

In API routes, follow the existing response and error-handling helpers where they fit. Across all applications, do not swallow failures, leak internal details, or introduce a second error contract without a concrete need.

## UI and accessibility

The accessibility target for Admin and Public Web is WCAG 2.2 AA, across supported design presets, light and dark themes, locales and responsive layouts. WAVE AIM 10/10 is an additional quality target, not proof of conformance. Apply the [accessibility skill](.agents/skills/nextpress-accessibility/SKILL.md) to UI changes and reviews.

Use semantic HTML and the existing primitives in the owning application before introducing new markup or components. Forms need associated labels, useful validation messages, keyboard-accessible controls, visible focus states, and correct loading/disabled/error semantics. Icon-only controls need an accessible name; decorative icons need to be hidden from assistive technology. Preserve meaningful headings, landmarks, live-region behavior, and keyboard interaction for dialogs, menus, comboboxes, and editors.

Admin-specific: prefer the existing admin UI primitives. Do not treat them as public-frontend defaults or move them into `packages/shared` without demonstrated cross-application use. For public-frontend work, derive rendering, caching, performance, and metadata/SEO decisions from its current Next.js implementation and the task requirements, not from admin conventions.

The shared ESLint configuration includes Next.js Core Web Vitals and React accessibility checks. Treat those checks as a baseline, not as a substitute for reviewing the user flow.

## Audit and investigation policy

Comprehensive or cross-project audits run only when the user requests one, auditing is the primary objective, a significant architectural, security, data-integrity or systemic quality risk requires it, or a complex cross-cutting change cannot be implemented safely without it. Define the scope and justification first.

For routine features, fixes, UI refinements and maintenance, inspect only the relevant implementation, dependencies, contracts and tests, then implement. Do not inventory the repository by default, re-investigate established findings, create unnecessary reports, turn implementation tasks into analysis-only tasks, or reload unrelated skills and files. Reuse applicable documentation and verified results, expand investigation only on concrete evidence, and keep debugging bounded. Targeted inspection, security checks, dependency analysis and verification needed for safe implementation remain expected.

## Visual regression and browser verification

- Visual regression testing runs only when explicitly requested, for UI/UX, design-system, accessibility or visual audits, for complex UI changes or redesigns, or when shared design-system components or tokens have broad visual impact. Do not start it merely because a task or phase is ending.
- For routine fixes, minor UI or styling changes, backend changes and regular features, prefer targeted unit, component and integration tests; run targeted functional browser tests only when affected behavior needs them. Functional E2E testing is distinct from visual regression testing. This limits execution, not test quality or coverage.
- Verify visual changes in the hydrated, rendered application; source inspection, computed CSS assumptions, unit tests and builds do not establish visual correctness. Wait for hydration and transitions, check actual geometry, overflow, focus and interaction where they are part of the change.
- When justified, define the affected screens, breakpoints, themes, locales and interactions first; reuse recent evidence whose inputs are unchanged; use bounded timeouts and retries; distinguish application defects from automation failures; do not modify working application code to compensate for unreliable automation.
- Save requested visual evidence under the existing `.notes/admin-redesign/` structure and keep it local unless tracked documentation is requested.
- Use the existing guarded browser/E2E runners for database-backed flows and the [disposable resource rules](#disposable-docker-tests).
- Report the screens, viewports, themes, locales and interactions actually verified, with evidence paths and incomplete coverage. Never describe untested states as verified.

## Code quality

Before creating or modifying maintained JS/JSX/MJS/CJS/TS/TSX/MTS/CTS source, explicitly read and apply [.agents/skills/nextpress-readability/SKILL.md](.agents/skills/nextpress-readability/SKILL.md), alongside relevant implementation/testing skills and verification. Its [source conventions](.agents/skills/nextpress-readability/references/source-conventions.md) are the authoritative detailed coding standard. Discovery metadata alone does not apply a skill. When creating, modifying, diagnosing or reviewing tests, also read and apply [.agents/skills/nextpress-testing/SKILL.md](.agents/skills/nextpress-testing/SKILL.md); identify the regression each test protects and document equivalent coverage before consolidating or removing a test.

When modifying an existing production, test, or tooling file, review its complete contents and directly related integration points, not only changed lines. Apply consistent conventions throughout the file; fix confirmed, low-risk correctness, lifecycle, error handling, state restoration, isolation, duplication, naming, and organization issues. Report larger architectural or behavioral opportunities separately rather than expanding focused work without bounds.

Root `.oxfmtrc.json` owns layout across maintained JS/TS modules, CSS/SCSS, JSON/JSONC, YAML, Markdown/MDX and HTML. Shared ESLint owns quality rules, braced control flow and imports; TypeScript owns types; `scripts/readability-core.mjs` checks structural spacing around control flow and selected multiline operation initializers, and workspace lint runs it with the owning ESLint configuration. Git selection and formatter ignore patterns exclude generated/vendor/public assets, migrations and lockfiles; Prisma, SQL, shell, TOML, environment templates and binary assets are outside Oxfmt's policy. These gates do not establish cohesion or architecture; contextual review is still required, and agent discovery is a convenience, not an enforcement guarantee.

Format task-owned changes with `npm run format:changed` (add `-- --files path...` when unrelated user edits exist), then run the narrowest relevant checks. Use `npm run check:changed` only when aggregate staged, unstaged and untracked scope is intended; include `-- --base <ref>` for committed branch changes. Detection failure must fail, never cause empty success or implicit full-repository formatting. Changes to verification tooling or quality policy implementation also require `npm run format:check`, `npm run lint:readability` and `npm run check:changed:test`; instruction-only edits use `npm run agents:validate` and affected configuration validation. A stopped command does not verify later steps. Never suppress a failure to finish.

Changed-file commands inspect working-tree content at the union of staged, unstaged and untracked paths; `--base` adds committed branch paths. They do not certify index content. The pre-commit hook runs the readability regression tests, then lint-staged with its default stash/hide behavior to check and format the staged snapshot and restore unrelated unstaged edits, then affected unit tests. Do not run the staged helper directly as proof of index validation, disable hiding/stashing, or run hooks against a user's index merely to test them; use the isolated hook regression fixtures. No pre-push hook is installed; CI independently checks the repository. Final verification bypasses Turbo cache reads; ordinary workspace tasks retain caching with shared policy inputs.

Generated code must look intentionally written and maintained by experienced developers. Prefer simple solutions, descriptive names, native framework/library behavior, and focused files. Avoid generic boilerplate, wrapper layers, fragmented helpers, speculative abstractions, factories/managers/providers without a concrete need, `utils` dumping grounds, duplicate validation or types, needless `try/catch`, dead code, placeholder code, and inconsistent naming. Avoid decorative emoji in production code, configuration, and logs unless it is intentionally part of the product. Comments should explain why a non-obvious decision exists, not narrate obvious code. Do not split code solely to satisfy a size signal or move complexity into poorly named helpers.

The [engineering-quality policy](docs/engineering-quality.md) is the single owner of the structural thresholds, their blocking classification, the exception rules and the reduction plan. Numeric structure limits are blocking: `npm run structure:check` (run by `npm run lint:root`, and therefore by CI) fails on any new violation, any growth of a recorded violation, and any stale baseline entry for the thresholds read from that policy. `npm run structure:changed` (run by `npm run check:changed`) also fails when a touched file keeps an unapproved violation. Recorded debt in `scripts/structure-baseline.json` is not an exemption: reduce it when the file is touched, or obtain explicit user approval first. Only `npm run structure:baseline` may lower or remove entries without approval; adding or raising an entry requires the user's explicit approval, passed with `--user-approval` quoting that approval. A justification is not an approval, and an agent must never approve its own exception. A production, tooling or test file above the physical-line threshold is a mandatory structural review trigger, not a blocking limit: a touched file needs a recorded review in `scripts/structure-reviews.json`, and retaining it above the threshold needs the user's explicit approval. Responsibility separation, cohesion and test granularity have no numeric gate and remain required review under the [change](.agents/workflows/change.md) and [review](.agents/workflows/review.md) workflows. Passing lint, typecheck or tests does not establish maintainability compliance. Do not complete a task while an applicable requirement remains violated without explicit user approval; report the violation and ask.

## Testing and dependencies

- Add or update focused tests when behavior changes. Bug fixes should normally include a regression test that fails for the original defect. Do not weaken or delete a meaningful test to make a change pass.
- Prefer the platform and existing dependencies. Add or upgrade a dependency only when the task requires it and the benefit justifies the maintenance and security cost; follow the [dependency workflow](.agents/workflows/dependency-update.md).
- Change dependencies in the owning workspace and let npm update `package-lock.json`; do not hand-edit the lockfile.

## Disposable Docker tests

Use the guarded test runners for Docker-backed PostgreSQL. Give each run unique ownership labels and track the exact IDs returned during provisioning. Use isolated data and loopback bindings. On success, failure, or a handled interrupt, verify the local Docker context and resource ownership before removing the run's database container, dedicated network, and any explicitly owned volume. Preserve resources if verification fails and report the remaining IDs or names. Never prune Docker or clean by name prefix.

## Commands and environment

Run commands from the repository root unless a workspace is intentionally targeted. The package manager is npm `12.2.2`.

- `npm run dev`: run workspace development servers through Turbo.
- `npm run dev:web`: run `apps/web` at `http://localhost:49100`.
- `npm run dev:api`: run `apps/api` at `http://localhost:49102`.
- `npm run dev:admin`: run `apps/admin` at `http://localhost:49101`.
- `npm run build`: build all workspaces through Turbo.
- `npm run lint`: lint root tooling and all configured workspaces through Turbo.
- `npm run lint:fix`: apply the configured ESLint fixes.
- `npm run structure:check`: blocking repository-wide structure ratchet over the thresholds in [engineering-quality](docs/engineering-quality.md); `npm run structure:changed` adds the touched-file rule; `npm run structure:baseline` lowers recorded debt; `npm run structure:release` fails while any unapproved debt or unapproved physical-line review remains (see Code quality).
- `npm test`: run the Vitest suites in all test-bearing workspaces.
- `npm run coverage`: run those suites with V8 coverage.
- `npm run format:changed`: format changed source/config/style files; never falls back to full writes.
- `npm run format:check:changed`: check those files without writing.
- `npm run check:changed`: repository-level verification over the union of staged, unstaged and untracked paths; it may select full workspace checks when any path is unrecognized. Use for an intentional aggregate working-tree/release check, not automatically for each development task.
- `npm run check:changed -- --format --files path...` and `npm run check:changed -- --format-check --files path...`: format or check only explicit task-owned paths when unrelated changes exist.
- `npm run typecheck`: run TypeScript checks for supported workspaces through Turbo.
- `npm run agents:validate` and `npm run agents:test`: validate agent resources and run the validator's tests.
- `npm run prisma:generate`: generate Prisma artifacts through Turbo.
- `npm run prisma:migrate`: run the database migration workflow through Turbo; use only when a migration is required.
- `npm run db:up`: start local services from `docker-compose.yml`.
- `npm run bootstrap`: start local database services, then all development servers.

Useful narrow checks include `npm --workspace api run lint`, `npm --workspace api test`, `npm --workspace admin run lint`, `npm --workspace admin test`, `npm --workspace web run lint`, `npm --workspace web test`, `npm --workspace @nextpress/db run lint`, `npm --workspace @nextpress/db test`, `npm --workspace @nextpress/db run validate`, `npm --workspace @nextpress/shared test`, and `npm --workspace @nextpress/media-ui test`. Use the relevant checks for the files changed.

Keep verification task-scoped: format explicit task-owned paths, then run the owning workspace lint and the focused tests and typecheck the change requires. For CSS-only or minor UI changes, the formatter and owning workspace lint normally suffice. Avoid unnecessary full builds, repeated installs, database initialization and coverage runs; reuse valid results, servers and containers while their inputs are unchanged. Full workspace and release verification remains required when explicitly requested, when the release/CI workflow requires it, or when a risk or root-level change makes it applicable. Request elevated permissions only when needed and never bypass sandbox, approval or security controls. Use subagents only when they offer a clear benefit.

Environment templates are `apps/api/.env.example`, `apps/web/.env.example`, `apps/admin/.env.example`, and `packages/db/.env.example`. Local database/auth-dependent flows require the corresponding environment and PostgreSQL setup. Do not assume port `3000`.

## Completion checklist

Before completing work:

- Compare the deliverables with every acceptance criterion; anything unmet makes the result partial.
- Review the final diff and confirm only intended files changed.
- Run task-scoped formatting and the narrowest relevant tests, lint, typecheck, build, validation, or flow check available for the change; report anything not run and why. Do not let unrelated staged or unstaged paths expand routine development verification.
- Verify every documented command, path, environment template, and package boundary against the repository.
- Check for duplicated or contradictory agent instructions.
- Confirm no secrets, generated artifacts, unrelated application behavior, schema changes, migrations, tests, CI, Husky, or dependency upgrades were added unless explicitly requested.
- Run `npm run structure:changed` for changed source and tests; no touched file may keep an unapproved structure violation, and no new violation or growth may remain.
- Run `git diff --check`. Never bypass a failing check or hook. Do not use `--no-verify` to make a commit succeed.
- Do not commit automatically. Task-specific explicit user authorization permits local commits after all applicable verification succeeds; stage only task-related files and allow Husky hooks to run normally. Pushes, merges, and pull requests always require separate authorization.
- Summarize changed files, verification performed, and any remaining observation or follow-up.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
