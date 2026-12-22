import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  blockingRuleIds,
  createStructureEslint,
  loadThresholds,
  measureResults,
  parseThresholds,
  reviewRuleId,
  root,
  thresholdsPath,
} from "./structure-rules.mjs";

const eslint = createStructureEslint();

function statements(count) {
  return Array.from(
    { length: count },
    (_, index) => `  total += ${index};`,
  ).join("\n");
}

function declarations(count) {
  return Array.from(
    { length: count },
    (_, index) => `const value${index} = ${index};`,
  ).join("\n");
}

async function measured(filePath, code) {
  const [result] = await eslint.lintText(code, { filePath });
  const measurement = measureResults([result]);

  assert.deepEqual(measurement.fatal, []);

  return measurement;
}

async function signalsFor(filePath, code) {
  const { violations } = await measured(filePath, code);

  return violations.map((violation) => ({
    rule: violation.rule,
    measured: violation.measured,
  }));
}

async function triggersFor(filePath, code) {
  const { reviews } = await measured(filePath, code);

  return reviews.map((review) => review.measured);
}

const ruleOf = (signals, rule) =>
  signals.filter((signal) => signal.rule === rule);

test("production file size passes at 500 counted lines and fails at 501", async () => {
  const at = await signalsFor("scripts/fixture.mjs", `${declarations(500)}\n`);

  const over = await signalsFor(
    "scripts/fixture.mjs",
    `${declarations(501)}\n`,
  );

  assert.deepEqual(ruleOf(at, "max-lines"), []);
  assert.deepEqual(
    ruleOf(over, "max-lines").map((signal) => signal.measured),
    [501],
  );
});

test("physical lines above 500 are a mandatory review trigger, not a blocking violation", async () => {
  const at = await triggersFor(
    "scripts/fixture.mjs",
    `${declarations(400)}${"\n".repeat(100)}`,
  );

  const over = await measured(
    "scripts/fixture.mjs",
    `${declarations(400)}${"\n".repeat(101)}`,
  );

  assert.deepEqual(at, []);
  assert.deepEqual(
    over.reviews.map((review) => review.measured),
    [501],
  );
  assert.deepEqual(over.violations, []);
});

test("test files above 500 physical lines are a review trigger, independent of counted lines", async () => {
  const over = await measured(
    "apps/api/src/a.test.ts",
    `${declarations(400)}${"\n".repeat(101)}`,
  );

  assert.deepEqual(
    over.reviews.map((review) => review.measured),
    [501],
  );
  assert.deepEqual(over.violations, []);
});

test("the physical-line review rule is excluded from the blocking rule set", () => {
  assert.equal(blockingRuleIds.has(reviewRuleId), false);
});

test("production function body passes at 50 counted lines and fails at 51", async () => {
  const at = await signalsFor(
    "scripts/fixture.mjs",
    `function run() {\n${statements(48)}\n}\n`,
  );

  const over = await signalsFor(
    "scripts/fixture.mjs",
    `function run() {\n${statements(49)}\n}\n`,
  );

  assert.deepEqual(ruleOf(at, "max-lines-per-function"), []);
  assert.equal(ruleOf(over, "max-lines-per-function").length, 1);
});

test("blank and comment lines do not count toward counted size signals", async () => {
  const body = `${statements(48)}\n\n  // explanation\n`;
  const signals = await signalsFor(
    "scripts/fixture.mjs",
    `function run() {\n${body}}\n`,
  );

  assert.deepEqual(ruleOf(signals, "max-lines-per-function"), []);
});

test("production control flow passes at depth 3 and fails at depth 4", async () => {
  const nested = (depth) =>
    `function run(a) {\n${"if (a) {\n".repeat(depth)}total += 1;\n${"}\n".repeat(depth)}}\n`;

  assert.deepEqual(
    ruleOf(await signalsFor("scripts/fixture.mjs", nested(3)), "max-depth"),
    [],
  );
  assert.deepEqual(
    ruleOf(await signalsFor("scripts/fixture.mjs", nested(4)), "max-depth").map(
      (s) => s.measured,
    ),
    [4],
  );
});

test("production parameters pass at four and fail at five", async () => {
  const withParams = (count) =>
    `function run(${Array.from({ length: count }, (_, index) => `p${index}`).join(", ")}) {\n  return p0;\n}\n`;

  assert.deepEqual(
    ruleOf(
      await signalsFor("scripts/fixture.mjs", withParams(4)),
      "max-params",
    ),
    [],
  );
  assert.equal(
    ruleOf(await signalsFor("scripts/fixture.mjs", withParams(5)), "max-params")
      .length,
    1,
  );
});

test("test case callbacks pass at 100 counted lines and fail at 101", async () => {
  const caseOf = (count) =>
    `it("keeps the case within its budget", () => {\n${statements(count)}\n});\n`;

  assert.deepEqual(
    ruleOf(
      await signalsFor("apps/api/src/a.test.ts", caseOf(98)),
      "nextpress-structure/test-case-lines",
    ),
    [],
  );
  const over = await signalsFor("apps/api/src/a.test.ts", caseOf(99));

  assert.deepEqual(
    over.map((s) => s.rule),
    ["nextpress-structure/test-case-lines"],
  );
});

test("describe suites are sized by file thresholds, not as test-case callbacks", async () => {
  const suite = `describe("large suite", () => {\n${statements(150)}\n});\n`;

  assert.deepEqual(
    ruleOf(
      await signalsFor("apps/api/src/a.test.ts", suite),
      "nextpress-structure/test-case-lines",
    ),
    [],
  );
});

test("test files use the 1000-line counted band and skip production depth and parameter signals", async () => {
  const at = await signalsFor(
    "apps/api/src/a.test.ts",
    `${declarations(1000)}\n`,
  );

  const over = await signalsFor(
    "apps/api/src/a.test.ts",
    `${declarations(1001)}\n`,
  );

  const nestedWithParams = await signalsFor(
    "apps/api/src/a.test.ts",
    "function helper(a, b, c, d, e) {\n  if (a) { if (b) { if (c) { if (d) { total += 1; } } } }\n}\n",
  );

  assert.deepEqual(ruleOf(at, "max-lines"), []);
  assert.deepEqual(
    ruleOf(over, "max-lines").map((s) => s.measured),
    [1001],
  );
  assert.deepEqual(
    nestedWithParams.map((s) => s.rule),
    [],
  );
});

test("parses the approved thresholds from the canonical policy and rejects a missing block", () => {
  const thresholds = loadThresholds();

  assert.deepEqual(thresholds.production, {
    countedLines: 500,
    physicalLines: 500,
    functionCountedLines: 50,
    nestingDepth: 3,
    parameters: 4,
  });
  assert.deepEqual(thresholds.test, {
    countedLines: 1000,
    physicalLines: 500,
    testCaseCountedLines: 100,
  });
  assert.throws(
    () => parseThresholds("# no block"),
    /must contain a json block/,
  );
  assert.throws(
    () =>
      parseThresholds(
        '## Machine-readable thresholds\n```json\n{"production":{"countedLines":"500"}}\n```',
      ),
    /must be an integer/,
  );
});

test("threshold values in the canonical policy drive the enforced ESLint options", async () => {
  const custom = parseThresholds(
    '## Machine-readable thresholds\n```json\n{"production":{"countedLines":7,"physicalLines":7,"functionCountedLines":50,"nestingDepth":3,"parameters":4},"test":{"countedLines":1000,"physicalLines":500,"testCaseCountedLines":100}}\n```',
  );

  assert.equal(custom.production.countedLines, 7);

  const strict = createStructureEslint({ thresholds: custom });

  const [result] = await strict.lintText(`${declarations(8)}\n`, {
    filePath: "scripts/fixture.mjs",
  });

  assert.deepEqual(
    ruleOf(measureResults([result]).violations, "max-lines").map(
      (s) => s.measured,
    ),
    [8],
  );
});

// Threshold numbers belong only to the canonical policy. Skills and workflows link to it.
const restatedThreshold =
  /\b(?:500|1,?000)\b[^\n]{0,30}\b(?:counted|physical)\b|\b(?:50|100)\b[^\n]{0,20}\bcounted lines\b|\bdeeper than 3\b|\bmore than 4 positional\b/i;
const guidanceFiles = [
  "AGENTS.md",
  ".agents/skills/nextpress-readability/SKILL.md",
  ".agents/skills/nextpress-readability/references/source-conventions.md",
  ".agents/skills/nextpress-testing/SKILL.md",
  ".agents/workflows/change.md",
  ".agents/workflows/review.md",
  ".agents/skills/nextpress-verification/SKILL.md",
];

test("guidance links to the canonical thresholds instead of restating them", async () => {
  for (const file of guidanceFiles) {
    const text = await readFile(path.join(root, file), "utf8");
    const match = text.match(restatedThreshold);

    assert.equal(match, null, `${file} restates a threshold: ${match?.[0]}`);
  }

  assert.match(thresholdsPath, /docs[\\/]engineering-quality\.md$/);
});
