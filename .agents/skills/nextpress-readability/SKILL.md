---
name: nextpress-readability
description: Required when creating or modifying maintained JavaScript, TypeScript, JSX or TSX source in NextPress, including tests and tooling; also use for readability reviews.
---

# Code readability

Read the authoritative [source conventions](references/source-conventions.md) before source edits, including logical grouping, braced control flow, named types and operation-specific asynchronous feedback. Preserve behavior and boundaries; review-only work does not authorize refactoring. Apply conventions during implementation and review all task-modified/new source before delivery.

Apply the [import-path policy](references/source-conventions.md#import-paths-and-public-entry-points): prefer relative paths within a component/feature and explicit public module entry points across boundaries. Do not replace local imports with broad barrels or add barrels just to shorten paths. IDE import-shortening suggestions are optional hints; review cycles and Server/Client boundaries before accepting them.

Apply [structural organization](references/source-conventions.md#structural-organization) to new and substantially modified modules. Use the [Structural Convention Review](references/source-conventions.md#structural-convention-review) workflow only for explicit structural review, cleanup or alignment requests; it supports repository, workspace, feature and changed-file scope, and distinguishes review-only from review-and-fix.

For test files and callbacks, apply the [testing review signals](../nextpress-testing/SKILL.md#design-and-review-standard) before adding scenarios and during final review. Evaluate extracted fixture modules by their own responsibilities and keep the behavior under test visible at the call site.

Oxfmt owns layout, shared ESLint owns braces, quality and imports, and TypeScript owns types. The readability checker owns structural blank lines, including the initializer boundaries described in the source conventions. Format task-owned files with `npx oxfmt --write <paths>`, check blank-line structure with `node scripts/readability.mjs --files <paths>` (repair with `--write`, then Oxfmt), and run the owning workspace's lint and typecheck. Pass explicit paths whenever unrelated user changes exist. Report contextual exceptions because green checks cannot establish cohesive architecture.

Make the control flow and domain intent easier to understand without introducing abstraction for its own sake. First inspect nearby code and follow its established naming and organization.

- Prefer descriptive names, direct control flow, and small cohesive functions. Keep app-specific code in its owning workspace.
- Avoid generic wrappers, helper dumping grounds, speculative factories, duplicated types or validation, and comments that narrate obvious behavior.
- When modifying an existing production, test, or tooling file, review the complete affected file and directly related integration points. Apply consistent structure throughout it; fix confirmed, low-risk correctness, lifecycle, error, state-restoration, isolation, duplication, naming, and organization defects. Keep larger architectural or behavioral work separate and report it.
- Use semantically accurate names that distinguish resource ownership, permissions, capabilities, and authorization. Name repeated meaningful values; extract helpers only for cohesive repeated behavior. Keep blank lines between independent multiline object/class methods, including async methods, and make Arrange–Act–Assert stages visible where they clarify tests.
- Preserve strict TypeScript, domain/schema-derived types, and existing error contracts. Do not trade correctness, authorization, accessibility, or performance for shorter code.
- Before adding or removing a dependency, verify the installed platform and first-party capabilities against applicable official documentation and establish a concrete need. Keep one authoritative validation rule at its owning boundary; share schemas only for genuinely shared contracts, and infer types from schemas where that improves consistency without obscuring the domain.
- Keep refactors behavior-preserving and separate them from behavior changes when that makes review clearer.
- Run relevant tests and static checks for changed behavior. See [NextPress verification](../nextpress-verification/SKILL.md).
