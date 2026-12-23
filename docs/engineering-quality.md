# Engineering quality

NextPress relies on a small set of automated checks, a written set of source conventions and code review. The working principles for contributors and coding agents are in [AGENTS.md](../AGENTS.md#engineering-principles).

## Automated checks

| Risk                       | Check                                                                                                                                                        | Where it runs                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Formatting drift           | `npm run format:check` (Oxfmt)                                                                                                                               | CI; staged files are formatted by the pre-commit hook                      |
| Lint and framework rules   | `npm run lint` (root tooling and each workspace's ESLint configuration)                                                                                      | CI; staged files are linted by the pre-commit hook                         |
| Readability spacing        | `npm run lint:readability` (the repository readability checker, see [source conventions](#source-readability-conventions))                                   | Workspace lint and `lint:root`; staged source files in the pre-commit hook |
| Type errors                | `npm run typecheck` (strict TypeScript)                                                                                                                      | CI                                                                         |
| Behaviour regressions      | `npm test`, `npm run coverage` (Vitest and React Testing Library)                                                                                            | CI                                                                         |
| Repository tooling         | `npm run test:scripts`                                                                                                                                       | CI                                                                         |
| Schema and database safety | `npm run prisma:validate`, guarded PostgreSQL suites (`apps/api/scripts/b04-postgres.ts content` and `security`)                                             | CI                                                                         |
| API contract               | `npm run openapi:validate`                                                                                                                                   | Local and CI                                                               |
| Buildability               | `npm run build`                                                                                                                                              | CI                                                                         |
| Browser journeys           | Playwright groups (`npm run test:e2e:functional` on pull requests and pushes, `npm run test:e2e:full` on version tags, scheduled runs in `e2e-extended.yml`) | CI                                                                         |
| Vulnerable dependencies    | `npm audit --omit=dev`, `npm audit` for the full tree                                                                                                        | CI and the dependency audit workflow                                       |
| Code scanning              | CodeQL                                                                                                                                                       | CI                                                                         |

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

## Source readability conventions

The following conventions govern source spacing, grouping and structure. The readability checker enforces the mechanical blank-line boundaries described in [Logical grouping](#logical-grouping); the rest is review guidance.

### Structural organization

Treat the following as a supported pattern, not a required file checklist:

```text
ComponentName/
  ComponentName.tsx
  ComponentName.types.ts
  ComponentName.constants.ts
  ComponentName.utils.ts
  ComponentName.hooks.ts
  ComponentName.test.tsx
  ComponentName.module.css
  index.ts
  components/
  hooks/
```

Prefer a component directory when multiple related implementation, test, style
or support files belong to that component. Keep a simple standalone component
in one file when that is clearer. Apply the following decisions by responsibility:

- Extract substantial, reusable or independently meaningful types into a named
  type module; keep small private types inline and reuse existing shared
  contracts instead of duplicating them.
- Put meaningful static configuration, mappings and reusable constants in the
  narrowest owning constants module. Trivial literals do not need a constants
  file.
- Extract cohesive pure transformations into focused utility modules when they
  are independently meaningful or testable. Keep small local helpers inline;
  do not collect unrelated helpers in generic `utils` directories or barrels.
- Extract stateful behavior, effects, subscriptions and reusable component
  logic into custom hooks when that clarifies responsibilities. Use a
  component-specific hooks module for cohesive hooks and a `hooks/` directory
  for multiple independently meaningful hooks. Do not extract hooks just to
  shorten a component; preserve effect order, cleanup, dependencies and
  server/client boundaries.
- Extract private child components for independently meaningful rendering
  responsibilities. Keep them with their owning component or feature; promote
  them to shared ownership only when actual consumers justify it.
- Colocate component-specific tests and styles where that fits their ownership.
  Preserve feature-level integration tests and shared styles at their proper
  level; do not force every test or stylesheet into a component directory.
- Use an intentional `index.ts` with explicit named exports when it defines an
  externally consumed component directory or cohesive module's public
  interface. Use direct imports for private implementation dependencies.
  Preserve package-level exports; avoid unnecessary barrels, wildcard exports,
  circular dependencies and re-export chains.

Choose the narrowest feature or module that owns shared implementation. Keep
Admin, API and Public Web independent; retain Web template registries and
independent presets, API domain and technical boundaries, Shared package public
interfaces, DB/Prisma ownership and repository tooling responsibilities. Apply
the same responsibility-based reasoning to services, modules, scripts and
packages without imposing React filenames on them. Avoid cross-feature leakage,
generic dumping grounds, premature sharing, duplicated implementations,
mechanical directory creation, arbitrary file-length targets and unnecessary
architectural migrations.

These rules apply to new components and modules. When substantially modifying
existing code, assess its structure and correct directly related inconsistencies
when justified; do not turn ordinary feature work into unrelated restructuring.
For dedicated structural review or refactoring, assess in-scope existing code
against the same conventions. Legacy status alone is not an exemption. Inspect
implementation responsibilities, not filenames alone.

#### Structural Convention Review

For an explicit structural review, cleanup or convention-alignment request,
scope the review to the full repository, one workspace, a feature or changed
files. Review actual responsibilities, component directories, public entry
points, types, constants, utilities, hooks, child components, test/style
colocation, naming, imports/exports, ownership, separation of concerns,
structural duplication, and unnecessary abstractions or support files.
Distinguish review-only requests from review-and-fix requests. For review-and-fix,
correct confirmed inconsistencies within scope and run proportionate verification.
If no justified changes are needed, say so. Do not run this workflow during
ordinary development unless the requested change calls for it.

#### Review signals

These are review prompts, not blocking limits. The repository does not enforce numeric line, function or parameter thresholds. Use these signals to decide whether a construct deserves a closer look.

Passing lint is not a maintainability review. When a signal applies,
identify the construct, its responsibilities, dependencies and control flow,
then correct a confirmed structural problem within scope. Do not split solely to
satisfy a size, extract single-use wrapper components or forwarding layers, move complexity into poorly named helpers, add forwarding
layers or barrels, or compress readable code. A cohesion conclusion must explain
the construct's responsibilities and why restructuring would reduce clarity or
violate a boundary. It is a finding for the change and review workflows and is
never an exception its author may approve.

- Imports: external and workspace packages first, app aliases second, relatives last, with one blank line between groups. Follow ESLint ordering/type-import policy. Preserve directives, side-effect import order and CSS cascade; do not blindly sort or delete potentially effectful imports.
- State/hooks: group related state and refs, derived setup, effects, handlers and render where dependencies allow. Preserve hook execution order. Separate independent effects and meaningful stages without spacing every declaration.
- Functions/methods: separate independent functions, function-valued declarations and adjacent multiline object or class methods with a blank line, whether synchronous or asynchronous. Keep overloads together and comments attached. Prefer descriptive names and focused responsibilities; extract helpers only when they clarify meaningful work. Avoid ambiguous boolean arguments and unnecessary one-line helpers.
- Control flow: always use braces for `if`, `else`, loops and similar statement bodies, including single-line guards. Prefer early returns; omit unnecessary `else` after an unconditional return. Avoid deeply nested conditional expressions; use explicit blocks for multi-step branches. Preserve evaluation order.
- JSX: name handlers containing multiple state updates, storage or substantial branching. Trivial argument forwarding can stay inline. Keep semantic groups visible without spacer nodes or changing whitespace-sensitive text.
- Cohesion: keep functions/components focused on a recognizable responsibility. Reuse owning-app primitives and colocate private logic. Small local extractions may clarify repeated work; avoid generic frameworks, extra providers, wrapper layers and speculative hooks.
- Types: use named aliases for repeated schema-derived types or complex component props. Preserve type-only import conventions, strict typing and boundary validation; avoid `any` and unnecessary assertions.
- Errors: distinguish validation, transport and domain failures. Use operation-specific action labels and success/error messages; retain useful safe error context and optimistic concurrency handling. Do not silently swallow failures. Keep cleanup in `finally` when needed.
- Async flow: keep asynchronous functions focused and avoid unnecessary nested `try`/`catch`/`finally` blocks. Use early returns and extract meaningful helpers when they clarify responsibilities or remove genuine duplication, not merely to reduce line count. Preserve resource ownership, cleanup, error propagation, transaction boundaries and concurrency semantics; necessary nesting is preferable to weakening them.
- Formatting: accept root Oxfmt layout, retaining logical blank lines it permits. Do not fight it with ignore directives or manual alignment. Check second-pass stability when introducing conventions.
- Boundaries: preserve App Router special files, Server/Client directives, server-only dependencies and authorization. Do not impose universal barrels or client directives to normalize structure.

### Logical grouping

For maintained JavaScript, TypeScript, JSX and TSX, separate distinct stages with
blank lines: guards, state setup/updates, data preparation, requests, response
validation, result processing, error handling and returns where separation helps.
Separate `if`, loops, `switch` and `try` from adjacent sibling statements.
Keep leading comments attached to the next statement and trailing comments
attached to the preceding statement. An `else if`, `else`, `catch`, `finally`
or the closing `while` of a `do` loop stays with its complete construct.
[The readability checker](../scripts/readability-core.mjs) checks sibling
boundaries. [Shared ESLint](../packages/eslint-config/base.js) requires
braces.

Keep tightly related declarations and setters together; separate independent
operations in longer functions without adding arbitrary or excessive blank lines.

Separate adjacent initialized declarations when an awaited call or tagged
template meets another call or computation and either initializer spans
multiple lines. Also separate a multiline conditional or binary computation
from a following synchronous call. A later operation can consume the previous
result and still mark a new stage.

The checker recognizes these initializer shapes and leaves compact
declarations, literal configuration, property reads and groups of synchronous
calls to contextual review. Add spacing to clarify distinct stages outside the
mechanical rule where it helps.

```ts
const mediaIds = parsed.pageDocument ? pageMediaIds(parsed.pageDocument) : [];

const mediaCount = await tx.media.count({
  where: {
    id: { in: mediaIds },
  },
});
```

```tsx
setBusy(true);
setMessage("");

try {
  await saveRevision();
} catch (error) {
  handleError(error);
} finally {
  setBusy(false);
}
```

Review grouping alongside Oxfmt and ESLint; formatting alone cannot infer intent.
Oxfmt preserves optional blank lines between methods, but does not insert every
required separation; apply the method convention during contextual review.
Apply these conventions to task-owned edits, without unrelated repository-wide rewrites.

Passing mechanical checks does not prove meaningful naming, logical grouping, appropriate extraction or cohesive architecture. Review the complete task diff and report specific contextual exceptions with reasons.

### Import paths and public entry points

Use relative imports for files within the same component or feature directory:
`./EmailField.types`, `./SignInFormFooter` and `./PostList` describe local ownership.
An alias is not an instruction to replace those paths with an umbrella import.

Across component/feature boundaries, prefer the owning module's explicit public
entry point. Reuse a component-level index when it already exists, such as
`@/ui/components/EmailField`. Where there is no index, a public module file such as
`@/components/public-ui/Container` is the entry point. A neighboring feature's
relative public entry is also valid; prefer an application alias over long parent
chains when it makes ownership clearer. Do not reach through an entry point into
another feature's private hooks, types or implementation files.

Do not add index/barrel files solely to shorten paths. Existing broad public
barrels can remain where their API is intentionally appropriate; prefer narrower
module entry points for new cross-boundary imports. Do not migrate existing
consumers or reorganize files as incidental cleanup.

An implementation must not import through its own public index or an ancestor
umbrella that re-exports it. That can form a cycle and couple otherwise independent
modules. Trace relevant re-exports and dependency direction before changing paths;
shorter spelling does not establish a safe dependency. Admin lint rejects static imports/re-exports
of a UI section's own `@/ui/components`, `@/ui/primitives` or `@/ui/shell` umbrella
from inside that section, including explicit index spellings. Relative ancestor
barrels and other cycles still need contextual review; this guard is not a complete
cycle detector.

Preserve `"use client"`, `"use server"`, `server-only`, type-only imports and
side-effect ordering. A barrel does not make a server module client-safe. Avoid
mixing server-only data access and client UI in a common entry point, and do not
add a directive to a barrel to disguise an invalid import.

Both applications' existing `@/*` aliases resolve within their own `src` directory.
ESLint's `import/order` groups alias imports but does not choose a path for you or
prove that its exports are safe. Do not add a universal relative-import ban,
alias-to-barrel autofix or cycle rule without reliable TypeScript alias resolution.
Treat WebStorm/WebStorm-family IDE import-shortening suggestions as optional
refactoring hints, not required quality fixes. Review the module boundary first.
