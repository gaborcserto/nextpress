import { chromium, expect } from "@playwright/test";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import {
  adminPort,
  adminOrigin,
  apiOrigin,
  apiPort,
  authenticationOrigin,
  containerName,
  databaseName,
  databasePassword,
  databaseUrl,
  dockerContext,
  image,
  port,
  repositoryRoot,
  runLabel,
  volumeName,
  webOrigin,
  webPort,
} from "./postgres-outage.config";
import {
  docker,
  inspectOwnedContainer,
  inspectOwnedVolume,
} from "./postgres-outage.docker";
import {
  verifyLocalDocker,
  watchDisposableInterrupt,
} from "../src/lib/testing/docker-database";

import type { Browser } from "@playwright/test";
import type { ChildProcess } from "node:child_process";

const require = createRequire(import.meta.url);
const processes: ChildProcess[] = [];
let browser: Browser | undefined;
let containerId: string | undefined;
let volumeCreated = false;

function initializeSettings() {
  execFileSync(
    "docker",
    [
      "--context",
      dockerContext,
      "exec",
      "-i",
      containerName,
      "psql",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      databaseName,
    ],
    {
      encoding: "utf8",
      input:
        "INSERT INTO \"SiteSettings\" (id, \"siteName\", \"siteDescription\", \"updatedAt\") VALUES ('default', 'Outage Verification', 'Disposable outage checks', now()) ON CONFLICT (id) DO UPDATE SET \"siteName\" = EXCLUDED.\"siteName\", \"updatedAt\" = now(); INSERT INTO \"Role\" (id, name) VALUES ('outage-admin', 'ADMIN'), ('outage-editor', 'EDITOR'), ('outage-author', 'AUTHOR'), ('outage-subscriber', 'SUBSCRIBER') ON CONFLICT (name) DO NOTHING;",
      stdio: ["pipe", "ignore", "inherit"],
      timeout: 30_000,
    },
  );
}

function run(command: string, args: string[], env = process.env) {
  const result = spawnSync(command, args, {
    cwd: repositoryRoot,
    env,
    encoding: "utf8",
    stdio: "inherit",
    timeout: 120_000,
    shell: process.platform === "win32" && command !== process.execPath,
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`${command} failed with exit code ${result.status}`);
  }
}

async function waitForHttp(url: string, expectedStatus: number) {
  for (let attempt = 0; attempt < 90; attempt++) {
    try {
      const response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(2000),
      });

      if (response.status === expectedStatus) {
        return response;
      }
    } catch {
      // Wait for the owned process to begin accepting requests.
    }

    await delay(500);
  }

  throw new Error(`Service did not return HTTP ${expectedStatus}: ${url}`);
}

async function waitForResponse(url: string) {
  for (let attempt = 0; attempt < 90; attempt++) {
    try {
      return await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(2000),
      });
    } catch {
      await delay(500);
    }
  }

  throw new Error(`Service did not accept HTTP requests: ${url}`);
}

function startApplication(
  workspace: "api" | "admin" | "web",
  portNumber: number,
) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "production",
    DATABASE_URL: databaseUrl,
    API_INTERNAL_ORIGIN: apiOrigin,
    BETTER_AUTH_URL: authenticationOrigin,
    NEXT_PUBLIC_BETTER_AUTH_URL: authenticationOrigin,
    NEXT_PUBLIC_ADMIN_URL: authenticationOrigin,
    NEXT_PUBLIC_PREVIEW_ORIGIN: webOrigin,
    PREVIEW_ADMIN_ORIGIN: adminOrigin,
    SITE_URL: webOrigin,
    BETTER_AUTH_SECRET: "outage-verification-secret-at-least-32-characters",
    HOSTNAME: "localhost",
    PORT: String(portNumber),
  };
  const child = spawn(process.execPath, ["server.js"], {
    cwd: resolve(
      repositoryRoot,
      `apps/${workspace}/.next/standalone/apps/${workspace}`,
    ),
    env,
    windowsHide: true,
    stdio: "inherit",
  });
  processes.push(child);

  child.once("error", (error) => {
    console.error(`Failed to start ${workspace}:`, error.message);
    process.exitCode = 1;
  });
}

function prepareStandaloneAssets(workspace: "api" | "admin" | "web") {
  const applicationRoot = resolve(repositoryRoot, `apps/${workspace}`);
  const staticAssets = resolve(applicationRoot, ".next/static");
  const standaloneStaticAssets = resolve(
    applicationRoot,
    `.next/standalone/apps/${workspace}/.next/static`,
  );

  if (!existsSync(staticAssets)) {
    throw new Error(`Production static assets are missing for ${workspace}`);
  }

  mkdirSync(standaloneStaticAssets, { recursive: true });
  cpSync(staticAssets, standaloneStaticAssets, { recursive: true });
}

async function stopApplications() {
  for (const child of processes.reverse()) {
    if (child.exitCode !== null || !child.pid) {
      continue;
    }

    if (process.platform === "win32") {
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } else {
      child.kill("SIGTERM");
    }
  }
}

async function waitForDatabase() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      docker(
        "exec",
        containerName,
        "pg_isready",
        "-U",
        "postgres",
        "-d",
        databaseName,
      );

      return;
    } catch {
      await delay(500);
    }
  }

  throw new Error("Disposable PostgreSQL did not become ready");
}

async function verifyNormalOperation() {
  const health = await fetch(`${apiOrigin}/api/health`);
  expect(health.status).toBe(200);

  const settings = await fetch(`${apiOrigin}/api/public/settings`);
  expect(settings.status).toBe(200);
  expect(await settings.json()).toMatchObject({
    siteName: "Outage Verification",
  });

  const providers = await fetch(`${apiOrigin}/api/discovery/providers`);

  if (!providers.ok) {
    throw new Error(
      `Provider discovery failed: ${providers.status} ${await providers.text()}`,
    );
  }

  const session = await fetch(`${apiOrigin}/api/discovery/session`);

  if (!session.ok) {
    throw new Error(
      `Session discovery failed: ${session.status} ${await session.text()}`,
    );
  }

  const protectedUsers = await fetch(`${apiOrigin}/api/admin/users`);
  expect(protectedUsers.status).toBe(401);
  expect(await protectedUsers.json()).toMatchObject({ error: "Unauthorized" });

  const apiNavigation = await fetch(`${apiOrigin}/api/public/settings`, {
    headers: { accept: "text/html", "sec-fetch-mode": "navigate" },
  });
  expect(apiNavigation.status).toBe(200);
  expect(apiNavigation.headers.get("content-type")).toContain(
    "application/json",
  );

  expect(
    (await fetch(`${webOrigin}/en/posts`, { redirect: "manual" })).status,
  ).toBe(200);
  expect(
    (await fetch(`${adminOrigin}/auth/sign-in`, { redirect: "manual" })).status,
  ).toBe(200);
  console.log("PASS normal PostgreSQL, API JSON, Web and Admin");
}

async function verifyOutage() {
  inspectOwnedContainer(containerId);
  docker("stop", containerId ?? "");
  const stopped = inspectOwnedContainer(containerId);
  expect(
    JSON.parse(
      docker("inspect", "--format", "{{.State.Running}}", containerId ?? ""),
    ),
  ).toBe(false);
  expect(stopped.Id).toBe(containerId);

  const jsonResponse = await fetch(`${apiOrigin}/api/public/settings`);
  expect(jsonResponse.status).toBe(500);
  expect(jsonResponse.headers.get("x-nextpress-service-unavailable")).toBe("1");
  expect(await jsonResponse.json()).toEqual({ error: "Unexpected error" });

  const sessionResponse = await fetch(`${apiOrigin}/api/discovery/session`);
  expect(sessionResponse.status).toBe(500);
  expect(sessionResponse.headers.get("x-nextpress-service-unavailable")).toBe(
    "1",
  );
  expect(await sessionResponse.json()).toEqual({ error: "Unexpected error" });

  await verifyFallbackPages();
}

async function verifyFallbackPages() {
  browser = await chromium.launch();
  const page = await browser.newPage();
  page.on("pageerror", (error) =>
    console.error("Browser error:", error.message),
  );
  page.on("requestfailed", (request) =>
    console.error(
      "Browser request failed:",
      request.url(),
      request.failure()?.errorText,
    ),
  );
  const apiPage = await page.goto(`${apiOrigin}/api/public/settings`);
  expect(apiPage?.status()).toBe(503);
  await expect(
    page.getByRole("heading", { name: "503 Service unavailable" }),
  ).toBeVisible();

  const missingApiPage = await page.goto(
    `${apiOrigin}/api/missing-browser-test`,
  );
  expect(missingApiPage?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "404 Page not found" }),
  ).toBeVisible();

  const webPage = await page.goto(`${webOrigin}/en/posts`);
  expect(webPage?.status()).toBe(500);
  await expect(
    page.getByRole("heading", { name: "Service temporarily unavailable" }),
  ).toBeVisible();
  expect(await page.locator("body").innerText()).not.toContain(
    databasePassword,
  );

  const adminPage = await page.goto(`${adminOrigin}/admin`);
  expect(adminPage?.status()).toBe(500);
  await expect(
    page.getByRole("heading", { name: "Service temporarily unavailable" }),
  ).toBeVisible();
  expect(page.url()).toContain("/admin");
  expect(await page.locator("body").innerText()).not.toContain(
    databasePassword,
  );
  console.log(
    "PASS real PostgreSQL outage, API JSON/HTML, Web and Admin fallbacks",
  );
}

async function verifyRecovery() {
  inspectOwnedContainer(containerId);
  docker("start", containerId ?? "");
  await waitForDatabase();
  inspectOwnedContainer(containerId);

  const settings = await fetch(`${apiOrigin}/api/public/settings`);
  expect(settings.status).toBe(200);

  await browser?.close();
  browser = await chromium.launch();
  const page = await browser.newPage();
  expect((await page.goto(`${webOrigin}/en/posts`))?.status()).toBe(200);
  expect((await page.goto(`${adminOrigin}/auth/sign-in`))?.status()).toBe(200);
  console.log("PASS PostgreSQL, API, Web and Admin recover after restart");
}

async function cleanup() {
  try {
    await browser?.close();
  } finally {
    try {
      await stopApplications();
    } finally {
      removeDatabaseResources();
    }
  }
}

function removeDatabaseResources() {
  verifyLocalDocker();

  if (containerId) {
    inspectOwnedContainer(containerId);
    docker("rm", "--force", containerId);
  }

  if (volumeCreated) {
    inspectOwnedVolume(volumeCreated);
    docker("volume", "rm", volumeName);
  }

  console.log("PASS disposable PostgreSQL container and volume cleanup");
}

async function createOutageDatabase(
  interruption: ReturnType<typeof watchDisposableInterrupt>,
) {
  docker(
    "volume",
    "create",
    "--label",
    runLabel,
    "--label",
    `nextpress.outage.database=${databaseName}`,
    volumeName,
  );
  volumeCreated = true;
  inspectOwnedVolume(volumeCreated);
  containerId = docker(
    "create",
    "--name",
    containerName,
    "--label",
    runLabel,
    "--label",
    `nextpress.outage.database=${databaseName}`,
    "--publish",
    `127.0.0.1:${port}:5432`,
    "--mount",
    `type=volume,src=${volumeName},dst=/var/lib/postgresql,volume-nocopy`,
    "--env",
    `POSTGRES_PASSWORD=${databasePassword}`,
    "--env",
    `POSTGRES_DB=${databaseName}`,
    image,
  );
  await interruption.checkpoint();
  docker("start", containerId);
  inspectOwnedContainer(containerId);
  await waitForDatabase();
  await interruption.checkpoint();
  const environment = { ...process.env, DATABASE_URL: databaseUrl };
  run(
    "npm",
    ["--workspace", "@nextpress/db", "run", "prisma:deploy"],
    environment,
  );
  await interruption.checkpoint();
  initializeSettings();
}

async function buildAndStartApplications(
  interruption: ReturnType<typeof watchDisposableInterrupt>,
) {
  const appEnvironment = { ...process.env, DATABASE_URL: databaseUrl };

  run(
    process.execPath,
    [require.resolve("turbo/bin/turbo"), "run", "build", "--concurrency=2"],
    appEnvironment,
  );

  await interruption.checkpoint();
  prepareStandaloneAssets("api");
  prepareStandaloneAssets("admin");
  prepareStandaloneAssets("web");
  startApplication("api", apiPort);
  startApplication("admin", adminPort);
  startApplication("web", webPort);
  await waitForHttp(`${apiOrigin}/api/health`, 200);
  await waitForResponse(`${adminOrigin}/auth/sign-in`);
  await waitForHttp(`${webOrigin}/en/posts`, 200);
}

async function main() {
  verifyLocalDocker();
  const existing = spawnSync(
    "docker",
    ["--context", dockerContext, "container", "inspect", containerName],
    { stdio: "ignore" },
  );

  if (existing.status === 0) {
    throw new Error("Generated disposable container name unexpectedly exists");
  }

  const interruption = watchDisposableInterrupt();

  try {
    await createOutageDatabase(interruption);
    await buildAndStartApplications(interruption);
    await interruption.checkpoint();
    await verifyNormalOperation();
    await interruption.checkpoint();
    await verifyOutage();
    await interruption.checkpoint();
    await verifyRecovery();
  } finally {
    try {
      await cleanup();
    } finally {
      interruption.close();
    }
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Outage verification failed",
  );
  process.exitCode = 1;
});
