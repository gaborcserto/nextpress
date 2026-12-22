# Engineering quality policy

This document is the single canonical owner of NextPress structural thresholds, their blocking or review classification, exception rules and the reduction plan for recorded structural debt. The agent skills, workflows and `AGENTS.md` link here instead of restating numbers. `scripts/structure-rules.mjs` reads the machine-readable block below, so the enforced values and this document cannot diverge.

## Scope and principle

Apply this policy to maintained production source, tests, tooling and configuration. Implementations must demonstrate correctness, readability, cohesion, clear responsibility ownership and testability. Passing lint, typecheck or tests does not establish maintainability; responsibility separation, cohesion and test granularity remain required review under the [change](../.agents/workflows/change.md) and [review](../.agents/workflows/review.md) workflows.

## Blocking thresholds

Each threshold below is blocking through `npm run structure:check`. Counted lines exclude blank and comment-only lines.

| Construct                                 | Threshold                 | Measure                |
| ----------------------------------------- | ------------------------- | ---------------------- |
| Production or tooling file                | above 500 counted lines   | file counted lines     |
| Function, method, arrow or component body | above 50 counted lines    | function counted lines |
| Control-flow nesting                      | deeper than 3 levels      | block nesting          |
| Positional parameters                     | more than 4               | parameter count        |
| Test file                                 | above 1,000 counted lines | file counted lines     |
| Test-case callback (`it`/`test`)          | above 100 counted lines   | callback counted lines |

A `describe` suite is sized by the file thresholds, not by the test-case callback threshold. Nested callbacks, cyclomatic complexity and cognitive complexity are not measured.

Review bands below the blocking thresholds are prompts for responsibility review, not limits. Production files around 300 lines may prompt early reassessment. Test files: 300 to 500 counted lines evaluate cohesion and growth; 500 to 800 explicitly review responsibility boundaries; 800 to 1,000 prioritize decomposition review; above 1,000 is blocking.

## Mandatory physical-line review

A production, tooling or test file above 500 physical lines (blank and comment lines included) is a mandatory structural review trigger. It is not a blocking numerical threshold and it is not recorded in the debt inventory. This requirement is adopted from the Weather App engineering-quality policy. Blank and comment lines are preserved; they must not be removed to avoid the trigger. The review is a responsibility assessment, not a line-count target: a file must not be mechanically decomposed solely to reduce its physical line count, and a retained file is assessed on its cohesion.

- A trigger in a file that the task does not touch is reported on every `npm run structure:check` run, so it cannot be dropped silently.
- A touched file with a trigger needs a review record in `scripts/structure-reviews.json`. The record states the file's physical size, the review (responsibilities, cohesion, what was assessed) and an `approval` field.
- The review is either a reduction, which removes the trigger, or retention above the threshold. Retention is an exception and needs the user's explicit approval in the `approval` field, quoting the user's words.
- A review goes stale when the file grows after it was recorded. A record for a file that is no longer above the threshold must be removed.
- `npm run structure:release` requires a user-approved review of every trigger.

## Touched-file and exception rules

1. A new violation, or growth of a recorded violation, fails `npm run structure:check`.
2. `npm run structure:changed` also fails when a touched file keeps any blocking violation without explicit user approval, and when a touched file has a physical-line trigger without a current user-approved review. Reduce within scope, or ask the user before completing.
3. A justification is not an approval. An exception is valid only after the user explicitly approves it, recorded with `--user-approval` (blocking debt, in `scripts/structure-baseline.json`) or in the `approval` field (physical-line review, in `scripts/structure-reviews.json`).
4. Agents must not approve their own exceptions, add approvals, or pass `--user-approval` on their own initiative.
5. A task must not complete while an applicable requirement is violated without the user's explicit approval. Report the violation and ask.
6. Automated suppressions (`eslint-disable`, `oxlint-disable`, ignore patterns for maintained source) require explicit user authorization and a stated reason. They are not a way to satisfy these thresholds.

## Recorded debt and reduction plan

`scripts/structure-baseline.json` is a temporary inventory of existing blocking structural debt. It is not an exemption list.

- **Phase 1, freeze (current):** the inventory may shrink without approval through `npm run structure:baseline`; adding or raising an entry requires explicit user approval. Entries are never deleted by hand to hide a violation.
- **Phase 2, reduction on touch (current):** rule 2 above forces every touched file to be reduced or approved. Reductions are made within the scope of the task that touches the file; repository-wide decomposition is a separate, user-authorized task.
- **Phase 3, release gate (before the release candidate):** `npm run structure:release` fails while any unapproved baseline entry remains, or while any physical-line trigger lacks a user-approved review. Before the release candidate, the user decides each remaining item: reduce it, or approve it with a recorded reason. The open decision is listed in [roadmap](roadmap.md).
- **Visibility:** `npm run structure:check` reports the blocking total, the count by rule, and the number of physical-line review triggers on every run.

The inventory must trend toward zero. An increase requires explicit user approval and is not an acceptable side effect of an unrelated change.

## Machine-readable thresholds

The gate reads this block. Changing a value here changes enforcement, and requires explicit user approval. `physicalLines` is the review trigger from the section above, not a blocking limit.

```json
{
  "production": {
    "countedLines": 500,
    "physicalLines": 500,
    "functionCountedLines": 50,
    "nestingDepth": 3,
    "parameters": 4
  },
  "test": {
    "countedLines": 1000,
    "physicalLines": 500,
    "testCaseCountedLines": 100
  }
}
```

## Verification commands

- `npm run structure:check`: blocking repository-wide check and review-trigger report, run by `npm run lint:root` and CI.
- `npm run structure:changed`: adds the touched-file rules; run by `npm run check:changed`.
- `npm run structure:baseline`: lowers or removes recorded debt; refuses any addition or increase without the user's approval.
- `npm run structure:release`: retirement check, fails while any unapproved debt or unapproved physical-line review remains.

Rules and commands are verified by `scripts/structure-rules.test.mjs` and `scripts/structure-gate.test.mjs`.
