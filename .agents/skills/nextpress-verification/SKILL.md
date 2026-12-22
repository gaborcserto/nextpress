---
name: nextpress-verification
description: Select, run, and report proportionate verification for NextPress code, configuration, and documentation changes.
---

# Change verification

For maintained source edits read [readability](../nextpress-readability/SKILL.md). Format task-owned files with `npm run format:changed`, then run the narrowest relevant lint, typecheck, and tests for the change. Use `npm run check:changed` only when aggregate staged, unstaged, and untracked scope is intended and appropriate; unrelated user changes can expand its checks. Use explicit `-- --files path...` for formatting when unrelated edits exist. Add `-- --base <ref>` for committed branch scope; an empty worktree does not verify a branch. Detection failure is an error. For changed maintained source or tests, `npm run structure:changed` is required before completion: it fails on new or grown numeric structure violations and on any unapproved violation in a touched file. Its result, and any unresolved violation, must be reported; a passing gate does not establish responsibility or cohesion.

Review all modified/new task files against selected skills and check formatting stability. Passing formatter/lint checks is not architectural review. Report scope, actual checks, exceptions and skipped checks.

For small refactors, use focused lint, affected application typechecks and relevant existing tests; add tests only for changed behavior or a demonstrated regression. Avoid unrelated builds, audits and full suites. If changed-file detection includes unrelated work and broadens checks, run explicit targeted checks and report the scope exception.

Read root and owning workspace scripts before selecting commands. Do not claim a check passed unless it ran successfully; report skipped checks and concrete environmental reasons.

When a command fails, inspect its error, correct invalid arguments or configuration,
and retry with a suitable command or alternative tool. Continue independent work.
Use bounded, evidence-driven attempts rather than repeating a failing command blindly;
an isolated recoverable command error is not a blocker.

Use the [execution workflow](../../workflows/execution.md) for checkpoints, recovery, and task status. Before reporting completion, compare the deliverables, verification evidence, and cleanup with the original acceptance criteria.

Track long-running verification until it completes, fails, or reaches a justified
execution deadline. An active, responsive process is not a technical blocker; do
not issue a final verification report while a required test is progressing normally.
Track process and resource ownership, progress, and operation-specific deadlines.
Distinguish a slow command from a stalled or terminated one using observed
progress and diagnostics. Record the actual exit status and final results. After success, failure, or interruption, confirm cleanup of owned
disposable resources using the repository's ownership safeguards.

Treat every verification process, server, port, container, network, database,
connection, temporary artifact, and browser as an explicitly owned resource.
Apply the [testing skill's resource lifecycle rules](../nextpress-testing/SKILL.md#resource-lifecycle) to verification harnesses. Check owned process exit, released ports, and removal of disposable resources or evidence as applicable. Report cleanup failures separately from test results.

Reproduce failures with the smallest relevant scope. Distinguish application
defects, incorrect assertions, fixture failures, test-order contamination, resource
contention, and infrastructure failures. Diagnose recurring timeouts before retrying
or changing limits. Preserve successful evidence and avoid repeating unaffected
verification.

- For behavior changes, run focused tests in the owning workspace, then relevant lint and typecheck. Follow [NextPress testing](../nextpress-testing/SKILL.md) for test design.
- For OpenAPI contract changes, run `npm run openapi:validate`. For database schema changes, follow the repository's Prisma workflow and do not edit generated artifacts.
- For database-backed verification, apply migrations as the verified migrator, then exercise application behavior as the restricted runtime role. Verify both identities independently. Use the intended grants on application objects; do not grant runtime ownership, DDL rights, or access to migration history to make a rehearsal pass.
- For validation/error changes, cover valid and invalid boundary values, stable status/error/field mapping, and authorization independently. For shared schema changes, verify affected API, Shared, Admin and Web consumers; for OpenAPI changes, check documented methods, inputs and responses against runtime behavior. Scale the checks to the consumers and security sensitivity actually changed.
- For instruction-only changes, run `npm run agents:validate` and check task-owned formatting and `git diff --check`. Verify changed references and configuration within scope. Reuse valid application verification when runtime inputs are unchanged.
- For repository configuration changes, check local references, scripts, and workflow syntax as applicable.
- Broader root checks include `npm test`, `npm run coverage`, `npm run lint`, `npm run typecheck`, and `npm run build`; choose those required by scope rather than running unrelated costly checks automatically.
- Review `git status` and the complete diff. Preserve unrelated changes and report exact commands and outcomes.
  For changes to verification tooling or quality policy implementation, also run `npm run format:check`, `npm run lint:readability` and `npm run check:changed:test`. See root AGENTS.md for index versus working-tree semantics and required failure recovery. Rerun final verification after corrections; do not count steps after a failed command as executed.
- For an existing production, test, or tooling file in scope, review its full contents and directly related integration points. Apply consistent conventions throughout the file; correct confirmed low-risk defects and report larger architectural work separately.

## Substantial integration test changes

Verify the affected scenario independently, then each changed suite. Exercise
relevant alternate execution orders and confirm the runner actually changes
the order under test. Use supported shuffling with a recorded seed, separate
invocations in a controlled sequence, or a deterministic reproduction. Include
populated state and page boundaries where they matter. Record fixture cleanup
and shared-state checks, then run the complete related integration suite and
any broader regressions justified by scope or risk.

Record the runner, seed or order, load, and diagnostic evidence for a flake.
A passing default-order run alone cannot close a known ordering defect.
Use observed readiness and state transitions. Preserve meaningful assertions
and justified deadlines. Diagnose failures before retrying. Avoid arbitrary
sleeps, forced interactions, blind retries, and timeout increases that mask
fixture or synchronization defects.

When structural changes affect cost, compare per-test and total time and
infrastructure startup counts when practical. Separate setup, test execution,
contention, and instrumentation so differences are interpretable.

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
