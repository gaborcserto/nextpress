import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));

export const formatterConfig = JSON.parse(
  readFileSync(new URL("../.oxfmtrc.json", import.meta.url), "utf8"),
);

export function fixture(t) {
  const directory = mkdtempSync(path.join(tmpdir(), "nextpress-quality-"));
  t.after(() => {
    assert.ok(directory.startsWith(path.resolve(tmpdir()) + path.sep));
    rmSync(directory, { recursive: true, force: true });
  });
  writeFileSync(
    path.join(directory, ".oxfmtrc.json"),
    JSON.stringify(formatterConfig),
  );

  return directory;
}

export function runGitHook({ cwd, env = process.env, timeoutMs = 120_000 }) {
  return new Promise((resolve, reject) => {
    const environment = { ...env };
    delete environment.NODE_TEST_CONTEXT;
    const child = spawn("git", ["hook", "run", "pre-commit"], {
      cwd,
      env: environment,
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
    });
    const timeout = setTimeout(() => {
      if (process.platform === "win32" && child.pid) {
        spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
          stdio: "ignore",
          timeout: 5000,
        });
      } else if (child.pid) {
        process.kill(-child.pid, "SIGKILL");
      }

      child.stdout.destroy();
      child.stderr.destroy();
      reject(
        new Error(
          `Git hook fixture timed out after ${timeoutMs}ms\n${stdout}\n${stderr}`,
        ),
      );
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (status) => {
      clearTimeout(timeout);
      resolve({ status, stdout, stderr });
    });
  });
}
