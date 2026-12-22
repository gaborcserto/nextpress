import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  applyBaselineUpdate,
  evaluateReviews,
  evaluateStructure,
  parseArguments,
  releaseFailures,
  releaseReviewFailures,
} from "./structure-gate.mjs";

function violation(overrides = {}) {
  return {
    key: "scripts/a.mjs|max-lines|File has too many lines (N). Maximum allowed is N.|0",
    file: "scripts/a.mjs",
    rule: "max-lines",
    measured: 600,
    line: 1,
    message: "File has too many lines (600). Maximum allowed is 500.",
    ...overrides,
  };
}

function baselineWith(key, value, approval = null) {
  return { entries: { [key]: { value, approval } } };
}

test("fails a new violation that has no baseline entry", () => {
  const { failures } = evaluateStructure({
    violations: [violation()],
    baseline: { entries: {} },
  });

  assert.equal(failures.length, 1);
  assert.match(failures[0], /^new violation scripts\/a\.mjs:1/);
});

test("fails when a recorded violation grows past its baseline value", () => {
  const key = violation().key;
  const { failures } = evaluateStructure({
    violations: [violation({ measured: 601 })],
    baseline: baselineWith(key, 600),
  });

  assert.match(failures[0], /^grew from 600 to 601/);
});

test("keeps unchanged debt in repository mode without treating it as an approved exception", () => {
  const key = violation().key;
  const { failures, debt } = evaluateStructure({
    violations: [violation()],
    baseline: baselineWith(key, 600),
  });

  assert.deepEqual(failures, []);
  assert.equal(debt.length, 1);
});

test("fails a touched file that keeps unapproved debt until it is reduced or approved", () => {
  const key = violation().key;
  const { failures } = evaluateStructure({
    violations: [violation({ measured: 600 })],
    baseline: baselineWith(key, 600),
    changedFiles: new Set(["scripts/a.mjs"]),
  });

  assert.equal(failures.length, 1);
  assert.match(failures[0], /touched unapproved violation/);
});

test("allows a touched file whose debt carries an explicit user approval", () => {
  const key = violation().key;
  const { failures } = evaluateStructure({
    violations: [violation({ measured: 600 })],
    baseline: baselineWith(key, 600, "user: keep until the parser rewrite"),
    changedFiles: new Set(["scripts/a.mjs"]),
  });

  assert.deepEqual(failures, []);
});

test("fails a stale baseline entry so resolved debt cannot linger as an exemption", () => {
  const key = violation().key;
  const { failures } = evaluateStructure({
    violations: [],
    baseline: baselineWith(key, 600),
  });

  assert.match(
    failures[0],
    /^stale baseline entry .* run npm run structure:baseline/,
  );
});

test("fails unparseable files instead of reporting a clean result", () => {
  const { failures } = evaluateStructure({
    violations: [],
    fatal: ["scripts/broken.mjs:3: Parsing error"],
    baseline: { entries: {} },
  });

  assert.match(failures[0], /^parse error: scripts\/broken\.mjs:3/);
});

test("refuses new or raised entries without approval, but lowers debt freely", () => {
  const raised = violation({ measured: 700 });
  const lowered = violation({
    key: "scripts/b.mjs|x|0",
    file: "scripts/b.mjs",
    measured: 80,
  });
  const { unapproved, entries } = applyBaselineUpdate({
    violations: [raised, lowered],
    baseline: {
      entries: {
        [raised.key]: { value: 600, approval: null },
        [lowered.key]: { value: 90, approval: null },
      },
    },
  });

  assert.deepEqual(
    unapproved.map((item) => item.key),
    [raised.key],
  );
  assert.equal(entries[lowered.key].value, 80);
});

test("records an approval only on the entries the user approved", () => {
  const approvedKey = "scripts/c.mjs|approved|0";
  const { entries, unapproved } = applyBaselineUpdate({
    violations: [violation({ key: approvedKey, measured: 90 })],
    baseline: { entries: {} },
    approval: "user: approved in this session",
  });

  assert.deepEqual(unapproved, []);
  assert.equal(entries[approvedKey].approval, "user: approved in this session");
});

test("bootstrap records existing debt without approving it", () => {
  const { entries, unapproved } = applyBaselineUpdate({
    violations: [violation()],
    baseline: { entries: {} },
    bootstrap: true,
  });

  assert.deepEqual(unapproved, []);
  assert.equal(Object.values(entries)[0].approval, null);
});

function trigger(file = "apps/a.tsx", measured = 520) {
  return { file, measured, rule: "nextpress-structure/physical-lines" };
}

test("a touched file above the physical threshold without a recorded review fails", () => {
  const { failures } = evaluateReviews({
    reviews: [trigger()],
    records: { entries: {} },
    changedFiles: new Set(["apps/a.tsx"]),
  });

  assert.match(
    failures[0],
    /mandatory structural review missing for apps\/a\.tsx \(520 physical lines\)/,
  );
});

test("a recorded review without user approval does not dismiss the trigger: a justification is not an approval", () => {
  const { failures } = evaluateReviews({
    reviews: [trigger()],
    records: {
      entries: {
        "apps/a.tsx": {
          physicalLines: 520,
          review: "cohesive: one screen",
          approval: null,
        },
      },
    },
    changedFiles: new Set(["apps/a.tsx"]),
  });

  assert.match(failures[0], /needs explicit user approval/);
});

test("a current review with explicit user approval passes for a touched trigger", () => {
  const { failures, pending } = evaluateReviews({
    reviews: [trigger()],
    records: {
      entries: {
        "apps/a.tsx": {
          physicalLines: 520,
          review: "cohesive: one screen",
          approval: "user: keep the screen together",
        },
      },
    },
    changedFiles: new Set(["apps/a.tsx"]),
  });

  assert.deepEqual(failures, []);
  assert.deepEqual(pending, []);
});

test("a review goes stale when the file grows after it was reviewed", () => {
  const { failures } = evaluateReviews({
    reviews: [trigger("apps/a.tsx", 530)],
    records: {
      entries: {
        "apps/a.tsx": {
          physicalLines: 520,
          review: "cohesive",
          approval: "user: keep",
        },
      },
    },
    changedFiles: new Set(["apps/a.tsx"]),
  });

  assert.match(failures[0], /review is stale for apps\/a\.tsx/);
});

test("triggers in untouched files are reported as pending review, not failed silently or blocking", () => {
  const { failures, pending } = evaluateReviews({
    reviews: [trigger()],
    records: { entries: {} },
    changedFiles: new Set(["scripts/other.mjs"]),
  });

  assert.deepEqual(failures, []);
  assert.deepEqual(
    pending.map((item) => item.file),
    ["apps/a.tsx"],
  );
});

test("a review record for a file no longer above the threshold is stale and must be removed", () => {
  const { failures } = evaluateReviews({
    reviews: [],
    records: {
      entries: {
        "apps/a.tsx": {
          physicalLines: 520,
          review: "x",
          approval: "user: keep",
        },
      },
    },
  });

  assert.match(failures[0], /stale review record for apps\/a\.tsx/);
});

test("release requires a user-approved review of every physical-line trigger", () => {
  assert.deepEqual(releaseReviewFailures([trigger()], { entries: {} }), [
    "release requires a user-approved structural review of apps/a.tsx (520 physical lines)",
  ]);
  assert.deepEqual(
    releaseReviewFailures([trigger()], {
      entries: {
        "apps/a.tsx": {
          physicalLines: 520,
          review: "x",
          approval: "user: keep",
        },
      },
    }),
    [],
  );
});

test("release retirement fails while any unapproved debt remains and passes when all debt is approved", () => {
  assert.deepEqual(
    releaseFailures({
      entries: { "scripts/a.mjs|x|0": { value: 600, approval: null } },
    }),
    ["release blocked by unapproved debt (600): scripts/a.mjs|x|0"],
  );
  assert.deepEqual(
    releaseFailures({
      entries: {
        "scripts/a.mjs|x|0": { value: 600, approval: "user: retained" },
      },
    }),
    [],
  );
});

test("rejects malformed gate arguments and invalid flag combinations", () => {
  assert.throws(
    () => parseArguments(["--user-approval"]),
    /requires the user's words or a value/,
  );
  assert.throws(
    () => parseArguments(["--update-baseline", "--user-approval", " "]),
    /requires the user's words or a value/,
  );
  assert.throws(
    () => parseArguments(["--bootstrap"]),
    /used only with --update-baseline/,
  );
  assert.throws(
    () => parseArguments(["--update-baseline", "--adopt-rule", "F: adopt"]),
    /Unknown argument --adopt-rule/,
  );
  assert.throws(
    () => parseArguments(["--release", "--changed"]),
    /standalone check/,
  );
  assert.throws(() => parseArguments(["--unknown"]), /Unknown argument/);
  assert.deepEqual(
    parseArguments(["--changed", "--base", "master"]).base,
    "master",
  );
  assert.equal(parseArguments(["--release"]).release, true);
});

test("structure gate is wired into root lint, changed-file verification and the tooling suite", async () => {
  const manifest = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8"),
  );

  const checkChanged = await readFile(
    new URL("./check-changed.mjs", import.meta.url),
    "utf8",
  );

  assert.match(
    manifest.scripts["lint:root"],
    /npm run structure:check && eslint/,
  );
  assert.equal(
    manifest.scripts["structure:changed"],
    "node scripts/structure-gate.mjs --changed",
  );
  assert.equal(
    manifest.scripts["structure:release"],
    "node scripts/structure-gate.mjs --release",
  );
  assert.match(checkChanged, /"structure:changed"/);
  assert.match(
    manifest.scripts["check:changed:test"],
    /scripts\/structure-gate\.test\.mjs/,
  );
  assert.match(
    manifest.scripts["check:changed:test"],
    /scripts\/structure-rules\.test\.mjs/,
  );
});
