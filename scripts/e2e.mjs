import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { tsImport } from "tsx/esm/api";

// Test groups select Playwright tags, projects and spec files. Group membership lives in
// the spec titles (@smoke, @critical, @visual, @cross-browser) so each run is explicit.
// Keep this table and the README tag documentation in agreement (docs/development.md).
const responsiveSpecs = [
  "admin-adaptive-listings.spec.ts",
  "admin-async-button.spec.ts",
  "admin-control-layout.spec.ts",
  "admin-cover-width.spec.ts",
  "admin-input-search.spec.ts",
  "admin-settings-page.spec.ts",
  "admin-tab-spacing.spec.ts",
  "admin-tablet-toolbar.spec.ts",
  "menus-style-check.spec.ts",
  "public-layout.spec.ts",
];

const groups = {
  default: {
    grep: "@smoke|@critical",
    projects: ["chromium"],
    families: false,
  },
  smoke: { grep: "@smoke", projects: ["chromium"], families: false },
  critical: { grep: "@critical", projects: ["chromium"], families: false },
  functional: { projects: ["chromium"], families: false },
  responsive: {
    specs: responsiveSpecs,
    projects: ["chromium"],
    families: false,
  },
  visual: { grep: "@visual", projects: ["chromium"], families: false },
  "cross-browser": { grep: "@cross-browser", families: false },
  full: { families: true },
};

const argumentsList = process.argv.slice(2);
const parsed = parseArguments(argumentsList);
const group = groups[parsed.group];

if (!group) {
  throw new Error(
    `Unknown E2E group ${parsed.group}; expected one of ${Object.keys(groups).join(", ")}`,
  );
}

const selectedGrep = parsed.grep ?? group.grep;
const selectedProjects = parsed.projects.length
  ? parsed.projects
  : (group.projects ?? []);
const runFamilies = group.families && !parsed.browserOnly;

const {
  disposableDockerContext,
  removeDisposableNetwork,
  verifyLocalDocker,
  verifyProvisioningCleanup,
  watchDisposableInterrupt,
} = await tsImport(
  "../apps/api/src/lib/testing/docker-database.ts",
  import.meta.url,
);

const specFiles = selectSpecFiles(parsed.specArguments, group.specs);
const perTestSpecFiles = new Set([
  "e2e/media-library.spec.ts",
  "e2e/media-library-editing.spec.ts",
  "e2e/media-library-lightbox.spec.ts",
]);
const mainSpecs = specFiles.filter(
  (specFile) => !perTestSpecFiles.has(specFile),
);
const perTestSpecs = specFiles.filter((specFile) =>
  perTestSpecFiles.has(specFile),
);
const perTestInvocations = perTestSpecs.flatMap((specFile) =>
  selectedTitles(specFile).map((title) => ({ specFile, title })),
);
const invocationCount = (mainSpecs.length ? 1 : 0) + perTestInvocations.length;

if (parsed.plan) {
  printPlan();
  process.exit(0);
}

verifyLocalDocker();
const dockerContext = disposableDockerContext().name;

const token = randomUUID();
const name = `nextpress-e2e-${token}`;
const networkName = `${name}-db`;
const imageReference = "postgres:18";
const port = 55441;
const environment = {
  ...process.env,
  NODE_ENV: "development",
  DATABASE_URL:
    "postgresql://postgres:disposable-e2e@localhost:55441/nextpress_e2e",
  BETTER_AUTH_SECRET: "disposable-e2e-auth-secret-at-least-32-characters",
  ADMIN_EMAIL: "admin@example.invalid",
  ADMIN_PASSWORD: "Disposable browser passphrase 2026",
  MEDIA_STORAGE_ROOT: path.resolve(".notes", "e2e-media", name),
  NEXTPRESS_E2E_IDENTITIES: "1",
};

function parseArguments(argv) {
  const result = {
    group: "default",
    grep: undefined,
    projects: [],
    plan: false,
    browserOnly: false,
    specArguments: [],
    passthrough: [],
  };

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    const [flag, inlineValue] = argument.startsWith("--")
      ? splitFlag(argument)
      : [argument, undefined];

    const takeValue = () => inlineValue ?? argv[++index];

    if (flag === "--group") {
      result.group = takeValue();
    } else if (flag === "--grep") {
      result.grep = takeValue();
    } else if (flag === "--project") {
      result.projects.push(takeValue());
    } else if (flag === "--plan") {
      result.plan = true;
    } else if (flag === "--browser-only") {
      result.browserOnly = true;
    } else if (argument.endsWith(".spec.ts")) {
      result.specArguments.push(argument);
    } else {
      result.passthrough.push(argument);
    }
  }

  return result;
}

function splitFlag(argument) {
  const separator = argument.indexOf("=");

  return separator < 0
    ? [argument, undefined]
    : [argument.slice(0, separator), argument.slice(separator + 1)];
}

function selectSpecFiles(specArguments, groupSpecs) {
  if (specArguments.length) {
    // Playwright reads test arguments as regular expressions, so use forward slashes on every platform.
    return specArguments.map(
      (specArgument) => `e2e/${path.basename(specArgument)}`,
    );
  }

  const allSpecs = readdirSync("e2e")
    .filter((name) => name.endsWith(".spec.ts"))
    .sort();
  const selected = groupSpecs
    ? allSpecs.filter((name) => groupSpecs.includes(name))
    : allSpecs;

  return selected.map((name) => `e2e/${name}`);
}

// Playwright compiles --grep itself, so ask it which tests match instead of compiling the
// expression here. Matching then follows Playwright's rules for every expression, including
// the internal group patterns and custom --grep values.
function selectedTitles(specFile) {
  const grepArguments = selectedGrep ? ["--grep", selectedGrep] : [];
  // Playwright exits non-zero both when nothing matches and for an invalid expression; the JSON
  // report separates the two, so read it before deciding whether to fail.
  const listing = spawnSync(
    process.execPath,
    [
      "node_modules/@playwright/test/cli.js",
      "test",
      specFile,
      "--list",
      "--reporter=json",
      ...grepArguments,
    ],
    { encoding: "utf8" },
  );
  const report = JSON.parse(listing.stdout);
  const failures = report.errors.filter(
    (error) => !error.message.startsWith("Error: No tests found."),
  );

  if (failures.length) {
    throw new Error(
      `Playwright could not list ${specFile}: ${failures[0].message}`,
    );
  }

  return [...new Set(listedTitles(report.suites))];
}

function listedTitles(suites) {
  return suites.flatMap((suite) => [
    ...(suite.specs ?? []).map((spec) => spec.title),
    ...listedTitles(suite.suites ?? []),
  ]);
}

function printPlan() {
  console.log(`Group: ${parsed.group}`);
  console.log(`Projects: ${selectedProjects.join(", ") || "all configured"}`);
  console.log(`Grep: ${selectedGrep ?? "none"}`);
  console.log(
    `Database families: ${runFamilies ? "content, security" : "skipped"}`,
  );
  console.log(
    `Spec files: ${specFiles.length} (${mainSpecs.length} shared-server, ${perTestSpecs.length} per-test)`,
  );
  console.log(`Playwright invocations: ${invocationCount}`);
  console.log(`Server startups per invocation: 3 (API, Admin, Web)`);
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function docker(...args) {
  return execFileSync("docker", ["--context", dockerContext, ...args], {
    encoding: "utf8",
    timeout: 30000,
  }).trim();
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    env: environment,
    stdio: "inherit",
    timeout: 600_000,
    ...options,
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`${command} failed (${result.status})`);
  }
}

// PDF upload fixtures are validated by qpdf. Without it every upload fails after a 60-second
// wait, so fail here with the cause instead. Git Bash PATH exports do not always reach child
// processes on Windows; set the PATH in the shell that starts this runner.
const qpdfCheck = spawnSync("qpdf", ["--version"], {
  env: process.env,
  stdio: "ignore",
});

if (qpdfCheck.error || qpdfCheck.status !== 0) {
  throw new Error(
    "qpdf is required by the E2E PDF fixtures; install it or add its bin directory to PATH",
  );
}

// Install only the browsers the selected projects use; an unfiltered run uses every project.
const browsersToInstall = selectedProjects.length
  ? selectedProjects
  : ["chromium", "firefox", "webkit"];
run(process.execPath, [
  "node_modules/@playwright/test/cli.js",
  "install",
  ...browsersToInstall,
]);

let container;
let network;
let image;
const interruption = watchDisposableInterrupt();

function verifyOwnedDatabase() {
  verifyLocalDocker();
  verifyProvisioningCleanup(
    { run: token, container, network, networkName, image, port },
    JSON.parse(docker("container", "inspect", container)),
    JSON.parse(docker("network", "inspect", network)),
  );
}

async function runTestStep(command, args, options) {
  await interruption.checkpoint();
  run(command, args, options);
  await interruption.checkpoint();
}

try {
  network = docker(
    "network",
    "create",
    "--driver",
    "bridge",
    "--label",
    `nextpress.disposable=${token}`,
    networkName,
  );
  container = docker(
    "create",
    "--name",
    name,
    "--label",
    `nextpress.disposable=${token}`,
    "--network",
    networkName,
    "--publish",
    `127.0.0.1:${port}:5432`,
    "--tmpfs",
    "/var/lib/postgresql:rw",
    "--env",
    "POSTGRES_PASSWORD=disposable-e2e",
    "--env",
    "POSTGRES_DB=nextpress_e2e",
    imageReference,
  );
  image = docker("image", "inspect", imageReference, "--format", "{{.Id}}");
  verifyOwnedDatabase();
  await interruption.checkpoint();
  docker("start", container);
  verifyOwnedDatabase();
  let databaseReady = false;

  for (let attempt = 0; attempt < 30; attempt++) {
    const ready = spawnSync(
      "docker",
      [
        "--context",
        dockerContext,
        "exec",
        container,
        "pg_isready",
        "-h",
        "127.0.0.1",
        "-U",
        "postgres",
      ],
      { stdio: "ignore", timeout: 30000 },
    );

    if (ready.status === 0) {
      databaseReady = true;
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
    await interruption.checkpoint();
  }

  if (!databaseReady) {
    throw new Error("Disposable E2E PostgreSQL never became ready");
  }

  // Upgrade populated pre-composition data, rather than testing only empty databases.
  const legacyRoot = path.resolve(".notes", "e2e-upgrades", name);
  const legacyMigrations = path.join(legacyRoot, "migrations");
  mkdirSync(legacyMigrations, { recursive: true });
  const migrationRoot = path.resolve("packages/db/prisma/migrations");

  for (const entry of readdirSync(migrationRoot, { withFileTypes: true })) {
    if (
      entry.isDirectory() &&
      entry.name < "20261110220000_page_working_revisions"
    ) {
      cpSync(
        path.join(migrationRoot, entry.name),
        path.join(legacyMigrations, entry.name),
        { recursive: true },
      );
    }
  }

  cpSync(
    path.join(migrationRoot, "migration_lock.toml"),
    path.join(legacyMigrations, "migration_lock.toml"),
  );
  const config = path.join(legacyRoot, "prisma.config.ts");
  writeFileSync(
    config,
    `import { defineConfig, env } from "prisma/config";
export default defineConfig({schema: ${JSON.stringify(path.resolve("packages/db/prisma/schema.prisma"))}, migrations: {path: ${JSON.stringify(legacyMigrations)}}, datasource: {url: env("DATABASE_URL")}});
`,
  );
  await runTestStep(process.execPath, [
    "node_modules/prisma/build/index.js",
    "migrate",
    "deploy",
    "--config",
    config,
  ]);
  const evidence = path.join(legacyRoot, "content-fingerprint.json");
  await runTestStep(process.execPath, [
    "node_modules/tsx/dist/cli.mjs",
    "e2e/legacy-content-fixtures.ts",
    "before",
    evidence,
  ]);
  run(
    process.execPath,
    ["../../node_modules/prisma/build/index.js", "migrate", "deploy"],
    { cwd: "packages/db" },
  );
  await runTestStep(process.execPath, [
    "node_modules/tsx/dist/cli.mjs",
    "e2e/legacy-content-fixtures.ts",
    "after",
    evidence,
  ]);

  // Guarded families own their independent clusters, roles, identity and cleanup.
  const families = runFamilies ? ["content", "security"] : [];

  for (const family of families) {
    await runTestStep(
      process.execPath,
      [
        path.resolve("node_modules/tsx/dist/cli.mjs"),
        "scripts/b04-postgres.ts",
        family,
      ],
      { cwd: "apps/api", env: process.env },
    );
  }

  await runTestStep(process.execPath, [
    "node_modules/tsx/dist/cli.mjs",
    "apps/api/scripts/bootstrap-admin.ts",
  ]);

  // One disposable administrator per spec file, so per-user mutation budgets are not shared.
  const identitySlugs = readdirSync("e2e")
    .filter((name) => name.endsWith(".spec.ts"))
    .map((name) => name.replace(/\.spec\.ts$/, ""))
    .sort();
  await runTestStep(process.execPath, [
    "node_modules/tsx/dist/cli.mjs",
    "apps/api/scripts/e2e-identities.ts",
    ...identitySlugs,
  ]);

  if (process.env.NEXTPRESS_E2E_WEB_PRODUCTION === "1") {
    const artifact = path.resolve(".notes", "e2e-builds", name);
    await runTestStep(process.execPath, [
      "scripts/package-app.mjs",
      "web",
      artifact,
    ]);
    await runTestStep(process.execPath, [
      "scripts/scan-artifacts.mjs",
      artifact,
    ]);
    environment.NEXTPRESS_E2E_WEB_ARTIFACT = artifact;
  }

  const projectArguments = selectedProjects.flatMap((project) => [
    "--project",
    project,
  ]);
  const grepArguments = selectedGrep ? ["--grep", selectedGrep] : [];
  const failedFiles = [];

  // Specs that share a process reuse one API, Admin and Web session. Each file signs in as
  // its own administrator (see e2e/admin-session.ts), so mutation budgets stay per file.
  if (mainSpecs.length) {
    try {
      await runTestStep(
        process.execPath,
        [
          "node_modules/@playwright/test/cli.js",
          "test",
          ...mainSpecs,
          "--output",
          path.resolve(".notes", "e2e-results", name, "shared"),
          ...grepArguments,
          ...projectArguments,
          ...parsed.passthrough,
        ],
        { timeout: 3_600_000 },
      );
    } catch {
      await interruption.checkpoint();
      failedFiles.push(`shared session (${mainSpecs.length} files)`);
    }
  }

  // A file that uploads more assets than the per-user creation budget (30 per 10 minutes) gets a fresh
  // API process for each of its tests, so one test cannot exhaust the budget for the next.
  for (const [index, { specFile, title }] of perTestInvocations.entries()) {
    try {
      await runTestStep(
        process.execPath,
        [
          "node_modules/@playwright/test/cli.js",
          "test",
          specFile,
          // Keep each run's traces and error context: the next run clears the default output folder.
          "--output",
          path.resolve(
            ".notes",
            "e2e-results",
            name,
            path.basename(specFile, ".spec.ts"),
            // Per-test invocations get their own folder; otherwise each test would replace the previous evidence.
            String(index).padStart(3, "0"),
          ),
          "--grep",
          escapeRegExp(title),
          ...projectArguments,
          ...parsed.passthrough,
        ],
        { timeout: 3_600_000 },
      );
    } catch {
      // An interrupt aborts the checkpoint and stops the run; any other failure is recorded per test.
      await interruption.checkpoint();
      failedFiles.push(`${specFile} (${title})`);
    }
  }

  if (failedFiles.length) {
    throw new Error(`Browser suites failed: ${failedFiles.join(", ")}`);
  }

  await runTestStep(process.execPath, ["scripts/e2e-outage.mjs"]);
} finally {
  try {
    verifyLocalDocker();

    if (container) {
      verifyOwnedDatabase();
      docker("container", "rm", "--force", container);
    }

    if (network) {
      removeDisposableNetwork(network, token);
    }

    if (container || network) {
      console.log(`Removed disposable E2E database resources for ${name}`);
    }
  } catch {
    console.error(
      `E2E cleanup failed for ${name} (${container ?? "no container"}, ${network ?? "no network"})`,
    );
    process.exitCode = 1;
  } finally {
    interruption.close();
  }
}
