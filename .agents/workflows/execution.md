# Execution continuity

Use this workflow for complex or long-running implementation, refactoring, migration, audit, and verification.

## Stage the work

Define acceptance criteria, dependencies, and an execution order. Work through one logical unit at a time and verify it before moving on. Run broader integration checks when related stages are complete. Continue through authorized stages and resolve routine choices within scope. Ask for input when an unresolved decision materially affects correctness, security, architecture, scope, or safe continuation.

Stages are internal steps, not approval gates. After investigation, planning or a progress update, continue with the next stage in the same task. A failed command, a large file, a long-running verification process or a temporary implementation difficulty is a problem to diagnose, not a reason to stop: inspect the output, correct the cause, use an appropriate alternative, and continue independent stages while one is blocked.

Load the evidence needed for the current stage. Reuse earlier investigations and valid checks. Prefer bounded reads, targeted searches, and concise diagnostics. Batch independent operations when safe and parallelize only when changes and resource use can be isolated. Avoid redundant installs, builds, processes, and checks. Diagnose the cause of repeated failures before retrying and keep required gates intact.

## Keep a recoverable checkpoint

For complex or long-running work, maintain a concise checkpoint in the repository's ignored local notes. In NextPress, use an existing task directory or `.notes/<task-identifier>/execution-state.md`. Straightforward tasks can use the current conversation.

- Record the task identifier, objective, baseline revision, original requirements, constraints, and acceptance criteria.
- List completed, current, and remaining stages, changed and new files, decisions, and any before-and-after coverage mapping.
- Record verification commands, observed results and exit statuses, active processes, and the ownership of temporary resources.
- Record failures, limitations, blockers, remaining risks, and the exact continuation point.

Update the checkpoint after meaningful implementation and verification stages, before expensive operations and context changes where practical, and when approaching detectable limits. Keep it local, untracked, and free of credentials, secrets, and sensitive data.

## Resume or hand off

On interruption, preserve user and task changes. When execution permits, update the checkpoint before stopping and separate verified results from pending work. On resume, read the latest checkpoint and compare it with Git status, the current diff, and any active processes or resources. Reconcile changes made since the checkpoint and resume from the latest valid stage. Repeat verification only when its inputs or conditions have changed enough to invalidate the evidence. Carry original requirements, constraints, decisions, and acceptance criteria across context changes so another compatible agent or session can continue.

Track commands through their actual exit status and resource cleanup using the [verification skill](../skills/nextpress-verification/SKILL.md). Stop when acceptance criteria are met, a genuine blocker prevents safe progress, a hard limit intervenes, or the user directs a stop. Hard platform, provider, context, token, and execution limits can prevent continuation or checkpoint writes. Promise automatic recovery only when the environment supports it.

## Report execution status

| Status              | Meaning                                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| PLANNED             | Stages and acceptance criteria are established.                                                                                              |
| IN PROGRESS         | Implementation or verification is active.                                                                                                    |
| PARTIAL             | Some required work remains. Record which work is unfinished.                                                                                 |
| INTERRUPTED         | An interruption or hard limit ended execution.                                                                                               |
| BLOCKED             | Safe progress depends on an external dependency, permission, or user decision. Report the obstacle, attempted recovery, and required action. |
| VERIFICATION FAILED | A required check failed and remains unresolved.                                                                                              |
| COMPLETED           | All required acceptance criteria are satisfied.                                                                                              |
| READY TO COMMIT     | Implementation and applicable pre-commit verification are complete. Commit authorization is separate.                                        |

Unfinished work alone does not establish a blocker. Continue independent work where possible. Record non-blocking limitations alongside the actual status.
