import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";

const require = createRequire(import.meta.url);

export function reportFormatterOutput(result, { log, verbose = false }) {
  const output = (result.stdout ?? "")
    .split(/\r?\n/)
    .filter(
      (line) =>
        verbose ||
        result.status !== 0 ||
        !/^Finished in \d+(?:\.\d+)?(?:ms|s) on \d+ files? using \d+ threads?\.$/.test(
          stripVTControlCharacters(line),
        ),
    )
    .join("\n")
    .trimEnd();

  if (output) {
    log(output);
  }

  if (result.stderr) {
    log(result.stderr.trimEnd());
  }
}

// Expected failure: the formatter already reported the offending files.
export class FormatterFailure extends Error {
  name = "FormatterFailure";
}

export function formatFiles(
  files,
  { cwd, write = false, log, verbose = false } = {},
) {
  // CI selects workspaces before installing dependencies.
  let formatter;

  try {
    formatter = path.join(
      path.dirname(require.resolve("oxfmt/package.json")),
      "bin/oxfmt",
    );
  } catch (error) {
    throw new Error(
      "Oxfmt is required for formatting. Run npm ci before formatting checks or writes.",
      { cause: error },
    );
  }

  const ignore = require("ignore");
  const config = JSON.parse(
    readFileSync(path.join(cwd, ".oxfmtrc.json"), "utf8"),
  );
  const configIgnores = ignore({ ignorecase: false }).add(
    config.ignorePatterns ?? [],
  );
  const fileIgnores = ignore({ ignorecase: false });

  for (const name of [".gitignore", ".prettierignore"]) {
    try {
      fileIgnores.add(readFileSync(path.join(cwd, name), "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }
  }

  const selected = [...new Set(files)].filter((file) => {
    if (!/\.(?:[cm]?[jt]sx?|css|scss|jsonc?|ya?ml|mdx?|html)$/.test(file)) {
      return false;
    }

    const relative = path
      .relative(cwd, path.resolve(cwd, file))
      .split(path.sep)
      .join("/");

    if (
      !relative.startsWith("../") &&
      !path.isAbsolute(relative) &&
      (configIgnores.ignores(relative) || fileIgnores.ignores(relative))
    ) {
      return false;
    }

    try {
      return statSync(path.resolve(cwd, file)).isFile();
    } catch (error) {
      if (error.code === "ENOENT") {
        return false;
      }

      throw error;
    }
  });

  if (!selected.length) {
    return selected;
  }

  // Without paths the CLI targets cwd. Never allow that implicit full write.
  let failureStatus;

  for (let offset = 0; offset < selected.length; offset += 20) {
    // Oxfmt 0.78 can expose secondary wrapping on its first pass. Write twice,
    // then require stability; never report a successful write that fails check.
    for (const mode of write
      ? ["--write", "--write", "--check"]
      : ["--check"]) {
      const result = spawnSync(
        process.execPath,
        [
          formatter,
          "--config",
          path.join(cwd, ".oxfmtrc.json"),
          "--disable-nested-config",
          mode,
          ...selected
            .slice(offset, offset + 20)
            .map((file) => path.resolve(cwd, file)),
        ],
        log
          ? { cwd, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }
          : { cwd, stdio: "inherit" },
      );

      if (log) {
        reportFormatterOutput(result, { log, verbose });
      }

      if (result.error) {
        throw result.error;
      }

      if (result.status !== 0) {
        failureStatus = result.status ?? 1;
      }
    }
  }

  if (failureStatus !== undefined) {
    throw new FormatterFailure(
      `Formatting ${write ? "write" : "check"} failed (${failureStatus}).`,
    );
  }

  return selected;
}
