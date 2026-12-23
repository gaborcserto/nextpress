import { execFile, spawn } from "node:child_process";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { waitForRehearsalApp } from "./rehearsal-app-readiness";
import { subprocessFailureMetadata } from "./verification-process";

import type { ChildProcess } from "node:child_process";

type RehearsalWorkspace = "api" | "admin" | "web";

type RunningApp = {
  child?: ChildProcess;
  key: string;
  port: number;
  diagnostics: string;
  stopping: boolean;
  unexpectedExit?: string;
  cancellation: AbortController;
  ready: Promise<void>;
};

const repositoryRoot = fileURLToPath(
  new URL("../../../../..", import.meta.url),
);
const runFile = promisify(execFile);
const ownedApps = new Map<string, RunningApp>();
const startedApps = new Set<RunningApp>();
const unexpectedExits = new Map<string, string>();

function assertPortAvailable(port: number) {
  return new Promise<void>((resolve, reject) => {
    const server = createServer();

    server.once("error", reject);
    server.listen(port, "localhost", () => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });
}

function appReadinessPath(workspace: RehearsalWorkspace) {
  return {
    api: "api/health",
    admin: "auth/sign-in",
    web: "live-preview",
  }[workspace];
}

function isRunning(child: ChildProcess) {
  return child.exitCode === null && child.signalCode === null;
}

function waitForExit(child: ChildProcess, timeoutMs: number) {
  if (!isRunning(child)) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.off("exit", onExit);
      reject(
        new Error(
          `Application process ${child.pid ?? "unknown"} did not exit within ${timeoutMs}ms`,
        ),
      );
    }, timeoutMs);

    function onExit() {
      clearTimeout(timeout);
      resolve();
    }

    child.once("exit", onExit);
  });
}

async function terminateOwnedApp(child: ChildProcess, port: number) {
  if (!child.pid || !isRunning(child)) {
    await waitForPortRelease(port);

    return;
  }

  if (process.platform === "win32") {
    let terminationError: unknown;

    try {
      await runFile("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        windowsHide: true,
        timeout: 10_000,
      });
    } catch (error) {
      // taskkill can report a disappearing descendant while the tree exits.
      terminationError = error;
    }

    try {
      await waitForExit(child, 10_000);
    } catch (error) {
      throw new Error(
        "Application process tree did not terminate " +
          subprocessFailureMetadata(terminationError),
        { cause: error },
      );
    }

    await waitForPortRelease(port);

    return;
  }

  try {
    process.kill(-child.pid, "SIGTERM");
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !("code" in error) ||
      error.code !== "ESRCH"
    ) {
      throw error;
    }
  }

  await waitForExit(child, 10_000).catch(async () => {
    try {
      process.kill(-child.pid!, "SIGKILL");
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("code" in error) ||
        error.code !== "ESRCH"
      ) {
        throw error;
      }
    }

    await waitForExit(child, 5_000);
  });
  await waitForPortRelease(port);
}

async function waitForPortRelease(port: number) {
  const deadline = Date.now() + 5_000;
  let lastError: unknown;

  while (Date.now() < deadline) {
    try {
      await assertPortAvailable(port);

      return;
    } catch (error) {
      lastError = error;
      await delay(100);
    }
  }

  throw new Error(
    `Port ${port} remained occupied after the owned application exited`,
    { cause: lastError },
  );
}

function launchOwnedApp(
  app: RunningApp,
  workspace: RehearsalWorkspace,
  port: number,
  environment: NodeJS.ProcessEnv,
): ChildProcess {
  const child = spawn(
    process.execPath,
    [
      join(repositoryRoot, "node_modules", "next", "dist", "bin", "next"),
      "dev",
      "--hostname",
      "localhost",
      "--port",
      String(port),
    ],
    {
      cwd: join(repositoryRoot, "apps", workspace),
      detached: process.platform !== "win32",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: environment,
    },
  );

  for (const stream of [child.stdout, child.stderr]) {
    stream?.on("data", (chunk: Buffer) => {
      app.diagnostics = `${app.diagnostics}${chunk.toString()}`.slice(-12_000);
    });
  }

  child.once("exit", (code, signal) => {
    if (!app.stopping && ownedApps.get(app.key) === app) {
      unexpectedExits.set(
        app.key,
        `Application ${app.key} exited unexpectedly (${signal ?? `code ${code}`})`,
      );
      app.unexpectedExit = unexpectedExits.get(app.key);
      ownedApps.delete(app.key);
    }
  });

  return child;
}

export async function startRehearsalApp(
  workspace: RehearsalWorkspace,
  port: number,
  environment: NodeJS.ProcessEnv,
) {
  const key = `${workspace}:${port}`;
  const unexpectedExit = unexpectedExits.get(key);

  if (unexpectedExit) {
    unexpectedExits.delete(key);
    throw new Error(unexpectedExit);
  }

  const existing = ownedApps.get(key);

  if (existing) {
    await existing.ready;

    if (!existing.child || !isRunning(existing.child)) {
      throw new Error(`Application ${key} exited after becoming ready`);
    }

    return;
  }

  const app: RunningApp = {
    key,
    port,
    diagnostics: "",
    stopping: false,
    cancellation: new AbortController(),
    ready: Promise.resolve(),
  };
  ownedApps.set(key, app);
  app.ready = launchAndWaitForApp(app, workspace, environment);

  await app.ready;
}

async function launchAndWaitForApp(
  app: RunningApp,
  workspace: RehearsalWorkspace,
  environment: NodeJS.ProcessEnv,
) {
  try {
    await assertPortAvailable(app.port);

    if (app.stopping) {
      throw new Error(`Application ${app.key} startup was cancelled`);
    }

    app.child = launchOwnedApp(app, workspace, app.port, environment);
    startedApps.add(app);
    await waitForRehearsalApp(
      app.child,
      `http://localhost:${app.port}/${appReadinessPath(workspace)}`,
      app.cancellation.signal,
    );
  } catch (error) {
    throw await abandonFailedStartup(app, error);
  }
}

// Stops whatever this startup launched and returns the error to report.
async function abandonFailedStartup(app: RunningApp, error: unknown) {
  app.stopping = true;
  let stopped = !app.child || !isRunning(app.child);

  try {
    if (app.child) {
      await terminateOwnedApp(app.child, app.port);
      stopped = true;
    }
  } catch (cleanupError) {
    return new AggregateError(
      [error, cleanupError],
      `Application ${app.key} failed to start and could not be stopped`,
    );
  } finally {
    if (stopped) {
      startedApps.delete(app);
      unexpectedExits.delete(app.key);

      if (ownedApps.get(app.key) === app) {
        ownedApps.delete(app.key);
      }
    }
  }

  return new Error(
    `${error instanceof Error ? error.message : String(error)}\n--- ${app.port} recent output ---\n${app.diagnostics.trim() || "No output captured"}`,
  );
}

export function rehearsalAppDiagnostics(
  workspace: RehearsalWorkspace,
  port: number,
) {
  return ownedApps.get(`${workspace}:${port}`)?.diagnostics ?? "";
}

export async function stopRehearsalApps() {
  const apps = [...new Set([...ownedApps.values(), ...startedApps])].reverse();
  const failures: Error[] = [];

  for (const app of apps) {
    app.stopping = true;
    app.cancellation.abort(new Error(`Stopping suite-owned app ${app.key}`));

    try {
      await app.ready;
    } catch (error) {
      if (error instanceof AggregateError) {
        failures.push(error);
      }
    }

    try {
      if (app.child) {
        await terminateOwnedApp(app.child, app.port);
      }

      if (app.unexpectedExit) {
        throw new Error(app.unexpectedExit);
      }
    } catch (error) {
      failures.push(
        new Error(
          "Could not stop suite-owned application " +
            app.key +
            ": " +
            (error instanceof Error ? error.message : String(error)),
          {
            cause: error,
          },
        ),
      );
    } finally {
      startedApps.delete(app);

      if (ownedApps.get(app.key) === app) {
        ownedApps.delete(app.key);
      }

      unexpectedExits.delete(app.key);
    }
  }

  if (failures.length) {
    throw new AggregateError(
      failures,
      failures.map((error) => error.message).join("; "),
    );
  }
}
