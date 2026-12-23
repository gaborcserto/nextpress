# NextPress agent resources

`../AGENTS.md` is the single source of truth for stable repository knowledge and rules. The readability conventions, with their examples, are in [the readability reference](skills/nextpress-readability/references/source-conventions.md). Readability applies to every maintained JS/TS/JSX/TSX source edit. Read the applicable skill bodies and references before implementation; discovery metadata alone is insufficient.

## Precedence and responsibilities

Explicit user instructions take precedence, then `../AGENTS.md`, then the workflows and skills below. A narrower resource adds detail for its scope and cannot silently weaken a broader rule; report a genuine conflict instead of choosing silently.

- **Repository knowledge:** `../AGENTS.md` describes NextPress structure, boundaries, commands, the execution contract and non-negotiable engineering rules.
- **Skills:** `skills/` contains technical guidance for recurring work that depends on NextPress-specific tooling or patterns. Each skill owns one concern; skills link to each other instead of restating rules, and links do not require recursive loading.
- **Workflows:** `workflows/` contains short procedures for safely carrying out a class of repository work.
- **Specialized agents:** none. Current review needs are covered without separate role prompts.
- **Provider integration:** Codex exposes repository skills when discovery is available; activation is not guaranteed. The root `CLAUDE.md` imports the canonical `AGENTS.md`. Claude reads selected repository skill bodies explicitly. Do not duplicate these instructions into provider-specific trees.

## Skill registry

Every skill directory is listed here so agents can discover it. Keep this list in step with the directories.

- `skills/nextpress-readability/SKILL.md`: required when creating or modifying maintained JS/TS/JSX/TSX, including tooling and tests; combine with the owning implementation skill.
- `skills/nextpress-testing/SKILL.md`: use when adding, changing, diagnosing, or reviewing tests and coverage.
- `skills/nextpress-verification/SKILL.md`: use to choose, run and report verification for a change.
- `skills/nextpress-react/SKILL.md`: use for React and Next.js App Router changes, including Server and Client Components.
- `skills/nextpress-api-contracts/SKILL.md`: use for API contract changes involving Zod, OpenAPI, or shared packages.
- `skills/nextpress-security/SKILL.md`: use for authentication, authorization, sessions, validation, media/uploads, embeds, external requests, secrets, dependencies and security reviews.
- `skills/nextpress-accessibility/SKILL.md`: use for Admin or Public Web UI changes and accessibility reviews against the WCAG 2.2 AA target.
- `skills/frontend-design/SKILL.md`: use for public frontend visual implementation, responsive layouts and visual review.
- `skills/nextpress-performance/SKILL.md`: use when investigating or changing rendering, data loading, bundle size or runtime performance.
- `skills/nextpress-ci-performance/SKILL.md`: use when evaluating CI runtime or optimization proposals.

## Workflows

- `workflows/execution.md`: staged work, checkpoints, continuation and recovery for complex or long-running tasks.
- `workflows/change.md`: use for features, bug fixes, and refactors.
- `workflows/review.md`: use for architecture, security, accessibility, performance, rendering, caching, SEO, reliability, or final audits where findings are the primary output.
- `workflows/dependency-update.md`: use when intentionally updating dependencies; includes security and workspace verification.

After changing these resources, check that every relative link resolves and that the registry above matches the skill directories. No validator runs for these files; a broken link or stale command is a review finding.

## Usage

Start with `AGENTS.md`, select applicable resources from the registry, inspect current repository facts, and review the task diff against the selected skills before completion. Run task-scoped verification appropriate to the change. Passing static checks is not architectural review. A task may use a skill and a workflow together when both add value.

Resources apply across the monorepo unless a section is explicitly labeled for one application. Inspect the owning application before reusing its conventions in the other; shared concerns do not imply shared implementation.

This directory is version controlled. Local IDE state, credentials, transcripts, scratch prompts, and provider caches should remain outside it or in already ignored local directories. Add provider-specific configuration only when a concrete integration requires it.
