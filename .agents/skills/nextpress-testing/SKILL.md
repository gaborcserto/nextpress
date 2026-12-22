---
name: nextpress-testing
description: Add, update, diagnose, or review NextPress tests and coverage using the repository's Vitest and React Testing Library setup. Use for behavior changes, regressions, test failures, or coverage work; not for checks unrelated to tests.
---

# NextPress testing

## Design and review standard

Plan test evidence alongside the change. Scale effort to regression likelihood
and impact, behavioral complexity and business importance, balanced against
execution time, maintenance and freedom to refactor. Not every change needs a
new test: extend an existing case when it adequately exercises the path. Bug
fixes should normally include a regression test, as required by the repository
guide. Prioritize business rules, validation and transformations, public and
integration contracts, security, privacy and accessibility, critical journeys,
state transitions, concurrency, error recovery and realistic boundary cases.

Unless a requirement or realistic regression warrants them, avoid tests that only
check trivial wrappers or constants, framework or library behavior, private
implementation details, static presentation, or exhaustive equivalent inputs.
Mock calls matter when they establish a boundary contract. Do not introduce
production abstractions solely to test trivial code or weaken assertions to make
tests easier to maintain.

Every test must protect an identifiable regression within one independently
diagnosable behavior or cohesive user journey. Several related assertions can
establish that scenario. Do not combine unrelated feature areas merely to reuse
expensive setup. Keep a cohesive integration journey together when splitting it
would repeat expensive setup with no diagnostic gain.

Before creating or extending a suite, check where the scenario belongs. Review
responsibility boundaries again during substantial modifications, dedicated
reviews, and final review of affected files. Separate distinct functional,
security, persistence, lifecycle, or integration boundaries. Prefer named
parameterized cases to nested loops when each case can execute independently.
Keep complete journeys when later actions are needed to prove the same behavior.

Use size to prioritize review of new or expanded suites and callbacks. The size
thresholds and review bands are owned by the
[engineering-quality policy](../../../docs/engineering-quality.md); this skill
does not restate them. Test-case callback and test-file limits are blocking
through `npm run structure:check`, and the remaining bands are review prompts
that the change and review workflows assess. A `describe` suite is sized by the
file thresholds, not by the test-case callback limit.

Small tests still need cohesive responsibilities. Split where unrelated behavior
can fail independently. Keep actions and meaningful assertions visible, and
extract support code only for a clear responsibility. Recorded debt above a
blocking threshold may not grow, and it may not survive a touch without explicit
user approval. Add an independently diagnosable scenario to a focused file when it
does not belong to the existing suite's responsibility; a suite split does not
itself satisfy the review.

Name tests for the observable behavior and relevant condition. A reader should
be able to identify the failed scenario from the test name and assertion. Keep
happy paths, validation failures, authorization decisions, and persistence
outcomes separate when they represent independently diagnosable behavior.

Use an Arrange–Act–Assert structure where it fits: group related declarations,
mock configuration and fixture preparation, then separate execution and related
assertions with blank lines at meaningful boundaries. Avoid interleaving unrelated
setup and execution or adding excessive spacing. Name operation results when that
clarifies the action and outcome; separate successive action and assertion phases
in a multi-step journey. Do not require phase comments when spacing is clear.
Use `describe` groups when they improve behavioral organization. Keep setup close
to the test. Extract focused local helpers when they remove real duplication and
leave the action and expected result visible, not merely to shorten the test.
Use small, representative fixtures and keep parameterized case tables beside
their tests. Give each variant a descriptive name and account for repeated
setup or rendering when adding variants. Reuse an existing owner-local fixture or
render helper when it represents the same boundary. Keep defaults meaningful and
expose relevant overrides. Spell out exceptional setup such as provider-free
rendering, hydration, or a different authorization context. Promote support code
only when its consumers need the same contract and lifecycle. Name fixtures for
a recurring application state. Leave scenario-specific inputs, boundary values,
and expected results visible. After adding cases, revisit the suite's behavioral
groups and keep related behavior discoverable.

During review, look for repeated fixture IDs, storage keys, setup and mock
configuration, identical fixture-builder calls, and repeated assertion-data
transformations within and across related tests. Prefer named constants or
focused local fixture factories; share helpers across files only for a genuinely
reusable contract. Keep intentionally unique identities unique. Test names must
describe guarantees the assertions directly establish; narrow an overclaim or
add the missing observable assertion. Do not extract short expressions or
repeated assertions mechanically.

Assert observable outcomes such as accessible controls and text, resolved or
rejected results, HTTP contracts, or server-confirmed persisted state. Assertions
about calls are useful when the call is part of a boundary contract. Prefer
examples with explicit expected outcomes over recreating the production algorithm.
Use snapshots and structural assertions only when the captured details are part
of the contract. Where timing, order or multiplicity matters, assert the state
before the action, the exact side effect at the expected boundary, and the absence
of a duplicate after the next relevant action. Exercise a distinguishing input
or intermediate state so a test fails when the named handler is removed.
For a no-op, establish the original state and verify that it survives the
interaction, including relevant precision, metadata, or resolved identity.
Assert the absence of callbacks, requests, or writes at the boundary that owns
the side effect. When the parent accepts a controlled component's output, feed
it back as a prop if later interactions depend on that acknowledgement.

Await the specific observable completion signal. Use bounded polling of
observable state when the boundary exposes no completion signal. Control races
with deferred promises and use fake timers for behavior governed by clocks
such as expiry, debounce, and retry. Advance the relevant clock, flush pending
work with the runner or React's `act` as needed, and restore real timers.

Mock external boundaries with realistic responses and errors while preserving
the behavior under test. Restore mocks, timers, globals, environment, and shared
state and clean up rendered UI and resources, including when assertions fail.
Restore original property descriptors when replacing existing state.

### Resource lifecycle

Register cleanup immediately after acquiring a resource, before further setup
can fail. For every acquired process, server, port, database connection/transaction,
temporary file/directory, browser/context/page, stream, timer, or other resource,
make ownership explicit and clean up only resources owned by the test/run. Cleanup
must cover success, partial initialization, failed assertions or operations,
timeouts, and interruptions where cleanup hooks can still run; be bounded,
awaited when correctness depends on completion, continue after an individual
cleanup failure, and retain actionable diagnostics. Reusable shared infrastructure
may be initialized once, but guard concurrent initialization, prevent duplicate
allocation, clear failed initialization for safe retry, detect unexpected exit,
and never adopt or terminate an unrelated resource. Use idempotent setup/cleanup
where repeated calls are possible.

Restore the actual prior database, permission, configuration, and environment
values in `finally`, not assumed defaults. Await required async work; do not leave
unhandled promises or fire-and-forget operations whose completion affects the
test. Distinguish retryable startup/transient responses from permanent failures.
Use observable readiness and state transitions instead of arbitrary sleeps where
possible. Keep assertion, HTTP, startup, operation, test, and cleanup deadlines
distinct, bounded, consistent, and justified by observed work; investigate the
cause before changing a timeout. Budget cold application initialization separately
from steady-state test work where the runner permits; justify each bound from
observed startup and operation times rather than raising a whole-suite timeout.

### Shared infrastructure and scenario state

Reuse suite-owned database servers, disposable clusters, connections, application
and browser processes, authentication infrastructure, and fixture builders where
safe. Isolate records, browser contexts and pages, files and media storage,
sessions, roles, ownership, singleton settings, environments, scheduled work,
and temporary resources per scenario. Coordinate only the shared resource that
requires it. Sequence dependent startup when needed and keep parallelism where
isolation and capacity allow. When splitting files, check runner discovery of
files and registered modules, fixed ports, process ownership, environment
handling, and how often the infrastructure starts.

Set up each case's preconditions explicitly. Use unique fixture identities,
query owned records, and derive counts, versions, and sequence expectations
from pre-action state and the expected transition. For global operations, account
for all matching records or establish an isolated dataset explicitly. Match the
complete observable value when a partial match could accept a defect.

For paginated reconciliation, enumeration, and similar operations, select the
fixture by identity and follow the returned cursor until it is found or results
end. Exercise the ordering and page boundary with earlier unrelated rows so the
target falls outside the first page. Preserve production limits and contracts.

Restore the actual prior values of every affected record or setting. Cleanup
uses current versions and ownership through supported lifecycle operations,
including cancellation of pending work. Preserve authorization, constraints,
writer fences, and immutable history. If retained history stays until disposable
teardown, document its lifetime and make later cases work with it present.

Resolve paths from the module or an explicitly established repository root, and
keep bind addresses, readiness URLs, and browser origins consistent. Use
cross-platform process-tree cleanup only where required and verified; preserve
cookie, CSRF, and trusted-origin behavior when network setup changes. Review the
complete contents of each modified existing test/tooling file and directly
related fixtures, not only the diff hunk; fix confirmed low-risk lifecycle,
isolation, state, assertion, naming, duplication, and organization defects.

Use fixed instants, explicit timezones and locales, and literal expected values
when those inputs affect the contract. Control only the clock needed for the
scenario. For UI timezone tests, keep resolution tables in the pure utility
suite and test how the UI validates or commits the result.

### Review coverage and cost

When adding, changing or reviewing tests, consider whether each in-scope case
should be kept, simplified, consolidated or removed. Simplify disproportionate
setup and consolidate genuinely equivalent cases; remove obsolete, trivial or
redundant cases only when no meaningful guarantee is lost. Do not remove valuable
tests merely to reduce counts or runtime, and never skip tests, exclude files or
lower quality gates to make checks pass.

Before substantial restructuring, map the original scenarios and meaningful
assertions to the intended surviving cases. Record the guarantees at each
boundary. For consolidation or removal, show how the survivor detects the same
regression. Review the mapping against the resulting assertions and checks.
Compare initial state, input representation, event path, intermediate state and
side effects. A shared result can conceal different regressions, such as creating
from empty state, editing an existing value or reselecting it. Use parameterized
cases when the setup and assertions genuinely align. Exercise distinct dismissal,
validation and confirmation paths when they establish different behavior.
Distinguish a usable default when context is absent from explicitly unavailable
state.
Check the testing level as well as the scenario. A schema, a route, and a real
database transaction can protect different failure modes for the same feature.
Preserve distinct authorization, security, validation, API contract, persistence,
timing, cancellation, cleanup, and async lifecycle coverage.

Use coverage reports to find potentially missing paths and inspect the
assertions that exercise them. Judge value by the behavior protected. Test
counts, assertion counts, source length, and coverage percentages are supporting
information, not targets; do not add assertions merely to execute lines. Preserve
configured coverage and quality gates. Use the [verification skill](../nextpress-verification/SKILL.md) for staged integration checks, order variations, and comparable timing evidence.

### Cohesion examples

Admission, publication controls, and acknowledged saves can be tested
independently when their setup is cheap. Keep PAGE and POST variants when their
editor paths protect distinct regressions. A save journey can also verify the
request and acknowledged UI state together when they establish the same outcome.

```tsx
it("keeps the publication date disabled for a private draft", async () => {
  renderPrivateDraft("PAGE");

  expect(
    await screen.findByRole("region", { name: "Private draft" }),
  ).toBeVisible();
  expect(screen.getByLabelText("Publish date", { exact: true })).toBeDisabled();
});
```

Avoid hiding the whole workflow behind a helper that only says what the test is
supposed to do:

```tsx
it("saves the draft", async () => {
  await runAllPrivateDraftAssertionsAndSave();
  expect(screen.getByLabelText("Title")).toHaveValue("Updated");
});
```

The title value may be optimistic. Assert the acknowledged request/response or
server-confirmed state that defines completion for the behavior under test.

Inspect the owning workspace's package scripts, Vitest configuration, nearby implementation, and nearby tests before choosing the test level. Keep tests beside the code they exercise using the existing `*.test.ts` or `*.test.tsx` convention.

## Choose the cheapest level that proves the contract

Repeat a guarantee at another level when it catches a distinct failure, such as
wiring, serialization or a database constraint. Keep setup and mocks proportional
to the behavior, and use representative equivalence classes for boundary cases.

- Test validation, transformations, role logic, and other pure behavior directly.
- For React UI, use React Testing Library through the owning app's jsdom setup.
  Prefer accessible roles, names, and labels. Scope lookups to a dialog, region,
  or form when that scope identifies the intended control. Prefer semantic
  identity over incidental position. Use synchronous assertions for synchronous
  effects and choose an interaction API that exercises the relevant behavior.
- API-specific: for route behavior, exercise exported route handlers with `Request` objects and mock external boundaries such as Prisma, hashing, and authentication. Cover authorization, invalid input, stable status/error contracts, and persistence calls without requiring a live database.
- For boundary validation, choose cases that protect behavior: missing, malformed, duplicate or unsupported values; normalization and bounds; cross-field rules; and unknown fields where compatibility makes them relevant. Assert stable error identifiers and field/path mapping at the HTTP contract. Keep authorization assertions separate from schema acceptance. Check OpenAPI consistency when the contract changes and client/server validation consistency when both are affected. Form errors should remain localizable; search and pagination tests should verify allowlists and limits.
- For Prisma schema invariants that do not require a database, follow the existing file-based schema test. Use database-backed tests only when the behavior cannot be established at a cheaper boundary and the required environment is part of the task.
- Use E2E for critical behavior that depends on the assembled application and browser.

All three applications alias `server-only` in their Vitest configuration. Read the owning application's setup and mocks before relying on them. Hoist module mocks when Vitest import ordering requires it.

During development, run the owning workspace's test command, optionally with a file path accepted by Vitest. Before completion, run the root `npm test` and `npm run coverage` when the scope or user request calls for repository-wide verification. Report the commands actually run and any environmental limitation; do not infer coverage quality solely from a passing command because the repository does not define coverage thresholds.
