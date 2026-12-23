import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { loadRootEnvironment } from "./root-environment";

let directory: string;

beforeEach(() => {
  directory = mkdtempSync(path.join(tmpdir(), "nextpress-root-env-"));
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

function writeRootFile(content: string) {
  writeFileSync(path.join(directory, ".env"), content, "utf8");
}

describe("root environment loading", () => {
  it("loads only the variables named in the scope", () => {
    writeRootFile("SCOPED=scoped-value\nOUTSIDE_SCOPE=secret-value\n");
    const target: NodeJS.ProcessEnv = {};

    loadRootEnvironment({ root: directory, scope: ["SCOPED"], target });

    expect(target.SCOPED).toBe("scoped-value");
    expect(target.OUTSIDE_SCOPE).toBeUndefined();
  });

  it("keeps a value already present in the process environment", () => {
    writeRootFile("SHELL_VALUE=file-value\n");
    const target: NodeJS.ProcessEnv = { SHELL_VALUE: "shell-value" };

    loadRootEnvironment({ root: directory, target });

    expect(target.SHELL_VALUE).toBe("shell-value");
  });

  it("loads every variable when no scope is given", () => {
    writeRootFile("FIRST=first\nSECOND=second\n");
    const target: NodeJS.ProcessEnv = {};

    loadRootEnvironment({ root: directory, target });

    expect(target.FIRST).toBe("first");
    expect(target.SECOND).toBe("second");
  });

  it("does nothing when the local file is absent, as in a deployed process", () => {
    const target: NodeJS.ProcessEnv = {};

    expect(() =>
      loadRootEnvironment({ root: directory, target }),
    ).not.toThrow();
    expect(target).toEqual({});
  });
});
