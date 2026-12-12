import { ESLint } from "eslint";
import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const eslint = new ESLint({ cwd: root });
const focusedTestMessage = "Focused tests must not be committed.";

async function focusedTestFindings(code, filePath) {
  const [result] = await eslint.lintText(code, { filePath });

  return result.messages.filter(
    (message) => message.message === focusedTestMessage,
  );
}

const focusedForms = [
  ["Vitest describe", "describe.only('suite', () => {});"],
  ["Vitest it", "it.only('case', () => {});"],
  ["Vitest test.each", "test.only.each([1])('case %i', () => {});"],
  ["Playwright describe", "test.describe.only('suite', () => {});"],
  ["Playwright serial", "test.describe.serial.only('suite', () => {});"],
];

for (const [name, code] of focusedForms) {
  test(`rejects focused ${name} tests`, async () => {
    const findings = await focusedTestFindings(code, "e2e/focused.spec.ts");

    assert.equal(findings.length, 1);
  });
}

test("allows unfocused and skipped tests", async () => {
  const code = [
    "describe('suite', () => {});",
    "test.describe.skip('suite', () => {});",
    "test('case', () => {});",
  ].join("\n");

  const findings = await focusedTestFindings(code, "e2e/unfocused.spec.ts");

  assert.deepEqual(findings, []);
});

test("does not apply the focused-test rule outside test files", async () => {
  const findings = await focusedTestFindings(
    "const options = { only: true };\ntest.only('case', () => {});",
    "scripts/example.mjs",
  );

  assert.deepEqual(findings, []);
});
