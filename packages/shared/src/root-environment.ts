import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

// Server and configuration use only. Import through the `root-environment` subpath, never from client code.

// Variables already present in the target (shell, CI, platform) are never replaced, so explicit
// overrides and test stubs keep precedence over the local file.
export function loadRootEnvironment({
  root,
  scope,
  target = process.env,
}: {
  root: string;
  scope?: readonly string[];
  target?: NodeJS.ProcessEnv;
}) {
  const file = path.join(root, ".env");

  if (!existsSync(file)) {
    return;
  }

  const values = parseEnv(readFileSync(file, "utf8"));

  for (const [name, value] of Object.entries(values)) {
    if (scope && !scope.includes(name)) {
      continue;
    }

    if (target[name] === undefined) {
      target[name] = value;
    }
  }
}
