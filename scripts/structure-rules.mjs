import { ESLint } from "eslint";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const thresholdsPath = path.join(root, "docs/engineering-quality.md");

const countingOptions = { skipBlankLines: true, skipComments: true };
const testGlobs = ["**/*.{test,spec}.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"];
const sourceGlobs = ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"];
// Public paths and vendored assets are not maintained source.
const excludedGlobs = ["**/public/**", "**/node_modules/**"];

export const lintTargets = [
  "apps/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}",
  "packages/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}",
  "scripts/**/*.{js,mjs,cjs}",
  "e2e/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}",
  "*.{js,mjs,cjs,ts}",
];

const testCaseRuleId = "nextpress-structure/test-case-lines";
const physicalRuleId = "nextpress-structure/physical-lines";
const suiteCalleeNames = [
  "describe",
  "suite",
  "beforeEach",
  "afterEach",
  "beforeAll",
  "afterAll",
];

// Blocking rules: a new or grown violation fails the structure gate.
export const blockingRuleIds = new Set([
  "max-lines",
  "max-lines-per-function",
  "max-depth",
  "max-params",
  testCaseRuleId,
]);

// The physical-line signal is a mandatory review trigger, not a blocking limit.
export const reviewRuleId = physicalRuleId;

// Describe suites are sized by the file thresholds. Only test-case callbacks are
// measured as callbacks, because built-in function rules would flag suites.
const testCaseRule = {
  meta: { type: "suggestion", schema: [{ type: "object" }] },
  create(context) {
    const sourceCode = context.sourceCode;
    const limit = context.options[0].max;
    const commentLines = commentLineNumbers(sourceCode);

    return {
      CallExpression(node) {
        const callback = testCaseCallback(node);

        if (!callback) {
          return;
        }

        const lines = countedLines(sourceCode, commentLines, callback);

        if (lines > limit) {
          context.report({
            node: callback,
            message: `Test case '${testCaseTitle(node)}' has too many lines (${lines}). Maximum allowed is ${limit}.`,
          });
        }
      },
    };
  },
};

// Physical lines include blank and comment-only lines, as ESLint's max-lines does
// when skipBlankLines and skipComments are off.
const physicalLinesRule = {
  meta: { type: "suggestion", schema: [{ type: "object" }] },
  create(context) {
    const limit = context.options[0].max;

    return {
      "Program:exit"(node) {
        const physical = context.sourceCode.lines.length;

        if (physical > limit) {
          context.report({
            node,
            message: `File has too many physical lines (${physical}). Maximum allowed is ${limit}.`,
          });
        }
      },
    };
  },
};

const structurePlugin = {
  rules: {
    "test-case-lines": testCaseRule,
    "physical-lines": physicalLinesRule,
  },
};

function commentLineNumbers(sourceCode) {
  const lines = new Set();

  for (const comment of sourceCode.getAllComments()) {
    for (
      let line = comment.loc.start.line;
      line <= comment.loc.end.line;
      line += 1
    ) {
      lines.add(line);
    }
  }

  return lines;
}

// Counts like ESLint's skipBlankLines and skipComments options.
function countedLines(sourceCode, commentLines, node) {
  let count = 0;

  for (let line = node.loc.start.line; line <= node.loc.end.line; line += 1) {
    const text = sourceCode.lines[line - 1].trim();
    const commentOnly = commentLines.has(line) && /^(\/\/|\/\*|\*)/.test(text);

    if (text !== "" && !commentOnly) {
      count += 1;
    }
  }

  return count;
}

// Returns the callback of a test case, not of a suite or hook.
function testCaseCallback(node) {
  const chain = calleeChain(node.callee);

  if (
    !["it", "test"].includes(chain[0]) ||
    chain.some((name) => suiteCalleeNames.includes(name))
  ) {
    return null;
  }

  return (
    node.arguments.find(
      (argument) =>
        argument.type === "ArrowFunctionExpression" ||
        argument.type === "FunctionExpression",
    ) ?? null
  );
}

function testCaseTitle(node) {
  const titleNode = node.arguments[0];

  return titleNode?.type === "Literal" ? String(titleNode.value) : "(untitled)";
}

// Member names from the root identifier, such as ["test", "only"].
function calleeChain(callee) {
  const names = [];
  let current = callee;

  while (current) {
    if (current.type === "CallExpression") {
      current = current.callee;
    } else if (current.type === "MemberExpression") {
      names.unshift(current.property.name);
      current = current.object;
    } else {
      if (current.type === "Identifier") {
        names.unshift(current.name);
      }

      current = null;
    }
  }

  return names;
}

export const requiredThresholds = {
  production: [
    "countedLines",
    "physicalLines",
    "functionCountedLines",
    "nestingDepth",
    "parameters",
  ],
  test: ["countedLines", "physicalLines", "testCaseCountedLines"],
};

// The canonical policy owns the numbers; the gate only reads them.
export function parseThresholds(markdown) {
  const section = markdown.indexOf("## Machine-readable thresholds");
  const block =
    section === -1
      ? null
      : markdown.slice(section).match(/```json\n([\s\S]*?)\n```/);

  if (!block) {
    throw new Error(
      "docs/engineering-quality.md must contain a json block under ## Machine-readable thresholds.",
    );
  }

  const thresholds = JSON.parse(block[1]);

  for (const [group, keys] of Object.entries(requiredThresholds)) {
    for (const key of keys) {
      if (!Number.isInteger(thresholds[group]?.[key])) {
        throw new Error(`Threshold ${group}.${key} must be an integer.`);
      }
    }
  }

  return thresholds;
}

export function loadThresholds(file = thresholdsPath) {
  return parseThresholds(readFileSync(file, "utf8"));
}

export function structureRulesFor({ production, test }) {
  return {
    production: {
      "max-lines": [
        "error",
        { max: production.countedLines, ...countingOptions },
      ],
      "max-lines-per-function": [
        "error",
        { max: production.functionCountedLines, ...countingOptions },
      ],
      "max-depth": ["error", production.nestingDepth],
      "max-params": ["error", production.parameters],
      [physicalRuleId]: ["error", { max: production.physicalLines }],
    },
    test: {
      "max-lines": ["error", { max: test.countedLines, ...countingOptions }],
      [physicalRuleId]: ["error", { max: test.physicalLines }],
      [testCaseRuleId]: ["error", { max: test.testCaseCountedLines }],
    },
  };
}

export function createStructureEslint({
  cwd = root,
  thresholds = loadThresholds(),
} = {}) {
  const rules = structureRulesFor(thresholds);

  return new ESLint({
    cwd,
    overrideConfig: [
      { ignores: excludedGlobs },
      { plugins: { "nextpress-structure": structurePlugin } },
      { files: sourceGlobs, ignores: testGlobs, rules: rules.production },
      { files: testGlobs, rules: rules.test },
    ],
  });
}

// `reviews` holds physical-line triggers. They are separate from `violations`, so
// they never enter the blocking baseline.
export function measureResults(results) {
  const violations = [];
  const reviews = [];
  const fatal = [];

  for (const result of results) {
    const file = path.relative(root, result.filePath).replaceAll("\\", "/");
    const occurrences = new Map();

    for (const message of result.messages) {
      if (message.fatal) {
        fatal.push(`${file}:${message.line}: ${message.message}`);
      } else if (message.ruleId === reviewRuleId) {
        reviews.push(measureMessage(file, message, occurrences));
      } else if (blockingRuleIds.has(message.ruleId)) {
        violations.push(measureMessage(file, message, occurrences));
      }
    }
  }

  return { violations, reviews, fatal };
}

// The identity drops measured numbers so a key survives size changes; the
// ordinal separates identical messages in one file.
function measureMessage(file, message, occurrences) {
  const identity = `${message.ruleId}|${message.message.replace(/\d+/g, "N")}`;
  const ordinal = occurrences.get(identity) ?? 0;

  occurrences.set(identity, ordinal + 1);

  return {
    key: `${file}|${identity}|${ordinal}`,
    file,
    rule: message.ruleId,
    measured: Number(message.message.match(/\((\d+)\)\. Maximum allowed/)[1]),
    line: message.line,
    message: message.message,
  };
}
