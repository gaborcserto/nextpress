import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { disposableDockerContext } from "../src/lib/testing/docker-database";
import {
  inspectVerificationProcess,
  redactVerificationOutput,
  subprocessFailureMetadata,
} from "../src/lib/testing/verification-process";

import type { SpawnSyncReturns } from "node:child_process";

type VerificationOutcome = ReturnType<
  typeof inspectVerificationProcess
>["outcome"];
type VerificationReport = ReturnType<
  typeof inspectVerificationProcess
>["report"];

type FailedVerification = {
  args: string[];
  outcome: VerificationOutcome;
  result: SpawnSyncReturns<string>;
  reportOutput: string;
  report: VerificationReport;
};

export function docker(...args: string[]) {
  try {
    return execFileSync(
      "docker",
      ["--context", disposableDockerContext().name, ...args],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 30000,
      },
    ).trim();
  } catch (error) {
    throw new Error(
      `Docker ${args[0]} failed ${subprocessFailureMetadata(error)} (credential output suppressed)`,
    );
  }
}

export function sql(container: string, database: string, statement: string) {
  try {
    return execFileSync(
      "docker",
      [
        "--context",
        disposableDockerContext().name,
        "exec",
        "-i",
        container,
        "psql",
        "-XAt",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "b04_provisioner",
        "-d",
        database,
      ],
      {
        input: statement,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
        timeout: 30000,
      },
    ).trim();
  } catch (error) {
    throw new Error(
      `Disposable SQL failed ${subprocessFailureMetadata(error)} (credential output suppressed)`,
    );
  }
}

export function npm(args: string[]) {
  const tests = args.includes("test");
  const reportDirectory = tests
    ? mkdtempSync(join(tmpdir(), "nextpress-verification-"))
    : undefined;
  const reportPath = reportDirectory
    ? join(reportDirectory, "report.json")
    : undefined;

  const result = spawnNpm(args, reportPath);
  const reportOutput =
    reportPath && reportDirectory
      ? takeReport(reportPath, reportDirectory)
      : "";

  const { outcome, report } = inspectVerificationProcess(
    { ...result, stdout: tests ? reportOutput : result.stdout },
    tests,
  );

  if (outcome !== "passed") {
    reportFailure({ args, outcome, result, reportOutput, report });
  }

  if (report) {
    console.log(
      `PostgreSQL tests: ${report.numPassedTests} passed, ${report.numFailedTests} failed, ${report.numPendingTests} skipped`,
    );
  } else {
    console.log(
      "Existing migrations applied to the verified disposable target",
    );
  }
}

function spawnNpm(args: string[], reportPath: string | undefined) {
  const command = [
    "--silent",
    ...args,
    ...(reportPath
      ? [
          "--reporter=default",
          "--reporter=json",
          `--outputFile.json=${reportPath}`,
        ]
      : []),
  ];
  const npmCli =
    process.platform === "win32"
      ? join(
          dirname(process.execPath),
          "node_modules",
          "npm",
          "bin",
          "npm-cli.js",
        )
      : "npm";

  return spawnSync(
    process.platform === "win32" ? process.execPath : npmCli,
    process.platform === "win32" ? [npmCli, ...command] : command,
    {
      // Prisma and test diagnostics can contain generated database identities.
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
      env: process.env,
    },
  );
}

// Reads the JSON report and always removes its temporary directory.
function takeReport(reportPath: string, reportDirectory: string) {
  let reportOutput = "";

  try {
    if (existsSync(reportPath)) {
      reportOutput = readFileSync(reportPath, "utf8");
    }
  } finally {
    if (existsSync(reportPath)) {
      unlinkSync(reportPath);
    }

    rmdirSync(reportDirectory);
  }

  return reportOutput;
}

function reportFailure(failure: FailedVerification): never {
  const { args, outcome, result, reportOutput, report } = failure;
  const diagnostics = redactVerificationOutput(
    [
      `Outcome: ${outcome}`,
      `status=${result.status} signal=${result.signal} error=${result.error?.message ?? "none"}`,
      `stderr (${Buffer.byteLength(result.stderr ?? "")} bytes):`,
      result.stderr ?? "",
      `stdout (${Buffer.byteLength(result.stdout ?? "")} bytes):`,
      result.stdout ?? "",
      "JSON report:",
      reportOutput,
    ].join("\n"),
  );
  mkdirSync(new URL("../../../.notes/", import.meta.url), {
    recursive: true,
  });
  writeFileSync(
    new URL("../../../.notes/np-final-postgres-failure.txt", import.meta.url),
    diagnostics,
    { mode: 0o600 },
  );
  console.error(
    redactVerificationOutput(
      `Verification process: ${outcome}; status=${result.status}; signal=${result.signal}; error=${result.error?.message ?? "none"}`,
    ),
  );
  // Print each stream separately so a long JSON report cannot hide stderr.
  console.error("stderr:", redactVerificationOutput(result.stderr ?? ""));

  console.error("stdout:", redactVerificationOutput(result.stdout ?? ""));

  if (report) {
    printFailedTests(report);
  }

  throw new Error(
    `Verification command failed (${outcome}): npm ${args.join(" ")}`,
  );
}

function printFailedTests(report: NonNullable<VerificationReport>) {
  console.error("Test report counts", {
    passed: report.numPassedTests,
    failed: report.numFailedTests,
    skipped: report.numPendingTests,
    failedSuites: report.numFailedTestSuites,
  });

  for (const suite of report.testResults) {
    if (suite.message) {
      console.error(redactVerificationOutput(suite.message));
    }

    for (const test of suite.assertionResults) {
      if (test.status === "failed") {
        console.error(
          redactVerificationOutput(
            `${test.fullName}\n${test.failureMessages.join("\n")}`,
          ),
        );
      }
    }
  }
}
