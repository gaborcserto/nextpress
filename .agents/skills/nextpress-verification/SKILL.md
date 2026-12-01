---
name: nextpress-verification
description: Select, run, and report proportionate verification for NextPress code, configuration, and documentation changes.
---

# Change verification

For maintained source edits read [readability](../nextpress-readability/SKILL.md). Format task-owned files with `npm run format:changed`, then run the narrowest relevant lint, typecheck, and tests for the change. Use `npm run check:changed` only when aggregate staged, unstaged, and untracked scope is intended and appropriate; unrelated user changes can expand its checks. Use explicit `-- --files path...` for formatting when unrelated edits exist. Add `-- --base <ref>` for committed branch scope; an empty worktree does not verify a branch. Detection failure is an error.

Review all modified/new task files against selected skills and check formatting stability. Passing formatter/lint checks is not architectural review. Report scope, actual checks, exceptions and skipped checks.

For small refactors, use focused lint, affected application typechecks and relevant existing tests; add tests only for changed behavior or a demonstrated regression. Avoid unrelated builds, audits and full suites. If changed-file detection includes unrelated work and broadens checks, run explicit targeted checks and report the scope exception.

Read root and owning workspace scripts before selecting commands. Do not claim a check passed unless it ran successfully; report skipped checks and concrete environmental reasons.

When a command fails, inspect its error, correct invalid arguments or configuration,
and retry with a suitable command or alternative tool. Continue independent work.
Use bounded, evidence-driven attempts rather than repeating a failing command blindly;
an isolated recoverable command error is not a blocker.

Before the final report, compare the original requirements and acceptance criteria
with the implementation, mandatory deliverables, verification evidence, and required
cleanup. Continue feasible outstanding work. A preliminary plan, incomplete assessment,
or NO-GO label does not substitute for completing the requested work. For a genuine
blocker, report the affected deliverable, concrete condition and evidence, recovery
attempts, why progress is prevented, and what is needed to continue. Preserve the
current state and complete independent work first; unfinished work alone is not a blocker.

Track long-running verification until it completes, fails, or reaches a justified
execution deadline. An active, responsive process is not a technical blocker; do
not issue a final verification report while a required test is progressing normally.
Retrieve the actual exit status, complete test summary, and relevant failure
diagnostics. After success, failure, or interruption, confirm cleanup of owned
disposable resources using the repository's ownership safeguards.

Treat every verification process, server, port, container, network, database,
connection, temporary artifact, and browser as an explicitly owned resource.
Register cleanup immediately after acquisition; on success, failure, cancellation,
or partial initialization, await bounded termination and cleanup, continue
independent cleanup after individual errors, and report actionable failures.
Never reuse or remove resources whose ownership is not verified. Shared setup must
be safe under concurrent/repeated initialization, recover after failed startup,
and detect unexpected process exit. Do not report a passing command until its
actual exit status and required cleanup are known.

Reproduce failures with the smallest relevant scope. Distinguish application
defects, incorrect assertions, fixture failures, test-order contamination, resource
contention, and infrastructure failures. Diagnose recurring timeouts before retrying
or changing limits. Preserve successful evidence and avoid repeating unaffected
verification. Report BLOCKED only for a concrete technical obstacle preventing safe
execution, after completing independent, unblocked work.

- For behavior changes, run focused tests in the owning workspace, then relevant lint and typecheck. Follow [NextPress testing](../nextpress-testing/SKILL.md) for test design.
- For OpenAPI contract changes, run `npm run openapi:validate`. For database schema changes, follow the repository's Prisma workflow and do not edit generated artifacts.
- For database-backed verification, apply migrations as the verified migrator, then exercise application behavior as the restricted runtime role. Verify both identities independently. Use the intended grants on application objects; do not grant runtime ownership, DDL rights, or access to migration history to make a rehearsal pass.
- For validation/error changes, cover valid and invalid boundary values, stable status/error/field mapping, and authorization independently. For shared schema changes, verify affected API, Shared, Admin and Web consumers; for OpenAPI changes, check documented methods, inputs and responses against runtime behavior. Scale the checks to the consumers and security sensitivity actually changed.
- For agent resources or repository configuration, validate local links, scripts, workflow syntax, and `git diff --check` as applicable.
- Broader root checks include `npm test`, `npm run coverage`, `npm run lint`, `npm run typecheck`, and `npm run build`; choose those required by scope rather than running unrelated costly checks automatically.
- Review `git status` and the complete diff. Preserve unrelated changes and report exact commands and outcomes.
  For changes to verification tooling or quality policy implementation, also run `npm run format:check`, `npm run lint:readability` and `npm run check:changed:test`. For instruction-only edits, validate affected instruction files and agent configuration. See root AGENTS.md for index versus working-tree semantics and required failure recovery. Rerun final verification after corrections; do not count steps after a failed command as executed.
- For an existing production, test, or tooling file in scope, review its full contents and directly related integration points. Apply consistent conventions throughout the file; correct confirmed low-risk defects and report larger architectural work separately.

## Historical and coverage-only failures

Verify in the condition that exposed the failure when available. For a coverage
timeout, compare focused execution with and without coverage, then run the complete
configured coverage suite and representative task overlap when practical. Record
worker limits, cache state, environment and comparable timing scope. Run coverage
commands for the same workspace sequentially or give them distinct report
directories. See
[CI performance](../nextpress-ci-performance/SKILL.md) for task-level comparisons.
Report the observed mechanism separately from an inferred cause, and describe a
historical failure as unreproduced when local evidence does not establish closure.
