import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { localChanges } from "./check-changed.mjs";
import {
  createStructureEslint,
  lintTargets,
  measureResults,
  root,
} from "./structure-rules.mjs";

export const baselinePath = path.join(root, "scripts/structure-baseline.json");
export const reviewsPath = path.join(root, "scripts/structure-reviews.json");

// Recorded debt is not an exception: it blocks growth, and a touched file that
// keeps it fails unless the user has approved that entry.
export function evaluateStructure({
  violations,
  fatal = [],
  baseline,
  changedFiles = new Set(),
}) {
  const failures = fatal.map((problem) => `parse error: ${problem}`);
  const debt = [];
  const seen = new Set();

  for (const violation of violations) {
    seen.add(violation.key);
    const entry = baseline.entries[violation.key];
    const location = `${violation.file}:${violation.line}: ${violation.message}`;

    if (!entry) {
      failures.push(`new violation ${location}`);
    } else if (violation.measured > entry.value) {
      failures.push(
        `grew from ${entry.value} to ${violation.measured} ${location}`,
      );
    } else if (!entry.approval) {
      if (changedFiles.has(violation.file)) {
        failures.push(
          `touched unapproved violation ${location}. Reduce it within scope or obtain explicit user approval.`,
        );
      }

      debt.push(violation);
    }
  }

  for (const [key, entry] of Object.entries(baseline.entries)) {
    if (!seen.has(key)) {
      failures.push(
        `stale baseline entry ${key} (was ${entry.value}); run npm run structure:baseline to remove it`,
      );
    }
  }

  return { failures, debt };
}

// A new or raised entry needs the user's approval, which makes it an exception.
// The one-time bootstrap is the only exception, and it records debt unapproved.
export function applyBaselineUpdate({
  violations,
  baseline,
  approval,
  bootstrap = false,
}) {
  const entries = {};
  const unapproved = [];

  for (const violation of violations) {
    const previous = baseline.entries[violation.key];
    const isNew = !previous;
    const grew = !isNew && violation.measured > previous.value;
    const value = violation.measured;

    if (!isNew && !grew) {
      entries[violation.key] = { value, approval: previous.approval };
    } else if (bootstrap) {
      entries[violation.key] = { value, approval: null };
    } else if (approval) {
      entries[violation.key] = { value, approval };
    } else {
      unapproved.push(violation);
      entries[violation.key] = { value, approval: null };
    }
  }

  return { entries, unapproved };
}

// Physical-line size is a mandatory review trigger, not a blocking limit. A
// changed file above the threshold needs a recorded review, and retaining it
// above the threshold needs the user's approval. Triggers in untouched files are
// reported on every run, so they cannot be dropped silently.
export function evaluateReviews({
  reviews,
  records,
  changedFiles = new Set(),
}) {
  const failures = [];
  const pending = [];
  const triggered = new Set();

  for (const signal of reviews) {
    triggered.add(signal.file);

    if (changedFiles.has(signal.file)) {
      failures.push(...reviewFailures(signal, records.entries[signal.file]));
    } else {
      pending.push(signal);
    }
  }

  for (const file of Object.keys(records.entries)) {
    if (!triggered.has(file)) {
      failures.push(
        `stale review record for ${file}: the file is no longer above the physical-line threshold; remove its record from scripts/structure-reviews.json`,
      );
    }
  }

  return { failures, pending };
}

function reviewFailures(signal, record) {
  const location = `${signal.file} (${signal.measured} physical lines)`;

  if (!record?.review) {
    return [
      `mandatory structural review missing for ${location}; record it in scripts/structure-reviews.json`,
    ];
  }

  if (signal.measured > record.physicalLines) {
    return [
      `structural review is stale for ${location}: the file grew after review at ${record.physicalLines} physical lines`,
    ];
  }

  if (!record.approval) {
    return [
      `retaining ${location} above the physical-line threshold needs explicit user approval`,
    ];
  }

  return [];
}

// Retirement: at release, every recorded entry must be a user-approved exception.
export function releaseFailures(baseline) {
  return Object.entries(baseline.entries)
    .filter(([, entry]) => !entry.approval)
    .map(
      ([key, entry]) =>
        `release blocked by unapproved debt (${entry.value}): ${key}`,
    );
}

// Retirement: at release, every physical-line review trigger needs a user-approved record.
export function releaseReviewFailures(reviews, records) {
  return reviews
    .filter((signal) => !records.entries[signal.file]?.approval)
    .map(
      (signal) =>
        `release requires a user-approved structural review of ${signal.file} (${signal.measured} physical lines)`,
    );
}

export async function readBaseline(file = baselinePath) {
  try {
    const { entries } = JSON.parse(await readFile(file, "utf8"));

    return { entries, exists: true };
  } catch (error) {
    if (error.code === "ENOENT") {
      return { entries: {}, exists: false };
    }

    throw error;
  }
}

export async function readReviews(file = reviewsPath) {
  try {
    const { entries } = JSON.parse(await readFile(file, "utf8"));

    return { entries };
  } catch (error) {
    if (error.code === "ENOENT") {
      return { entries: {} };
    }

    throw error;
  }
}

async function measureRepository() {
  const results = await createStructureEslint().lintFiles(lintTargets);

  return measureResults(results);
}

async function writeBaseline({ options, violations, fatal, baseline }) {
  if (options.bootstrap && baseline.exists) {
    throw new Error(
      "--bootstrap is only allowed when no baseline file exists.",
    );
  }

  if (fatal.length) {
    throw new Error(
      `Cannot update baseline with parse errors:\n${fatal.join("\n")}`,
    );
  }

  const { entries, unapproved } = applyBaselineUpdate({
    violations,
    baseline,
    approval: options.approval,
    bootstrap: options.bootstrap,
  });

  if (unapproved.length) {
    console.error(
      `Refusing to add or raise ${unapproved.length} baseline entries without --user-approval. Ask the user first:`,
    );

    for (const violation of unapproved) {
      console.error(`  ${violation.key} (${violation.measured})`);
    }

    process.exitCode = 1;

    return;
  }

  await writeFile(baselinePath, `${JSON.stringify({ entries }, null, 2)}\n`);
  console.log(
    `Wrote ${Object.keys(entries).length} structure baseline entries.`,
  );
}

function summarizeByRule(debt) {
  const counts = new Map();

  for (const violation of debt) {
    const rule = violation.rule.replace("nextpress-structure/", "");

    counts.set(rule, (counts.get(rule) ?? 0) + 1);
  }

  return [...counts].map(([rule, count]) => `${rule} ${count}`).join(", ");
}

function printSummary({ violations, approved, debt, reviews, pending }) {
  const byRule = debt.length ? ` (${summarizeByRule(debt)})` : "";

  console.log(
    `Structure: ${violations.length} signal(s), ${approved} user-approved, ${debt.length} unchanged baseline debt${byRule}.`,
  );
  console.log(
    `Structural review triggers (physical lines above threshold): ${reviews.length}, ${pending.length} not in the changed scope.`,
  );
}

function checkStructure({ options, measured, baseline, records }) {
  const { violations, reviews, fatal } = measured;
  const changedFiles = options.changed
    ? new Set(localChanges(undefined, options.base))
    : new Set();

  const { failures, debt } = evaluateStructure({
    violations,
    fatal,
    baseline,
    changedFiles,
  });
  const review = evaluateReviews({ reviews, records, changedFiles });
  const approved = violations.filter(
    (violation) => baseline.entries[violation.key]?.approval,
  ).length;

  failures.push(...review.failures);

  if (options.release) {
    failures.push(
      ...releaseFailures(baseline),
      ...releaseReviewFailures(reviews, records),
    );
  }

  printSummary({
    violations,
    approved,
    debt,
    reviews,
    pending: review.pending,
  });

  if (failures.length) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
  }
}

async function main(argv) {
  const options = parseArguments(argv);
  const measured = await measureRepository();
  const baseline = await readBaseline();

  if (options.updateBaseline) {
    await writeBaseline({ options, ...measured, baseline });
  } else {
    checkStructure({
      options,
      measured,
      baseline,
      records: await readReviews(),
    });
  }
}

const flagsWithValue = new Set(["--base", "--user-approval"]);
const flagsWithoutValue = new Set([
  "--changed",
  "--update-baseline",
  "--bootstrap",
  "--release",
]);

export function parseArguments(argv) {
  const options = {
    changed: false,
    updateBaseline: false,
    bootstrap: false,
    release: false,
    base: undefined,
    approval: undefined,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (flagsWithValue.has(argument)) {
      const value = argv[index + 1];

      if (
        value === undefined ||
        value.startsWith("--") ||
        value.trim() === ""
      ) {
        throw new Error(`${argument} requires the user's words or a value.`);
      }

      applyValueFlag(options, argument, value);
      index += 1;
    } else if (flagsWithoutValue.has(argument)) {
      options[flagName(argument)] = true;
    } else {
      throw new Error(`Unknown argument ${argument}`);
    }
  }

  validateOptions(options);

  return options;
}

function flagName(argument) {
  return argument
    .slice(2)
    .replace(/-(\w)/g, (_, letter) => letter.toUpperCase());
}

function applyValueFlag(options, argument, value) {
  if (argument === "--base") {
    options.base = value;
  } else {
    options.approval = value;
  }
}

function validateOptions(options) {
  if (options.bootstrap && (!options.updateBaseline || options.approval)) {
    throw new Error(
      "--bootstrap is used only with --update-baseline and no approval.",
    );
  }

  if (options.release && (options.updateBaseline || options.changed)) {
    throw new Error("--release is a standalone check.");
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main(process.argv.slice(2));
}
