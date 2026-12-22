import { ESLint } from "eslint";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";

import { root } from "./quality-test-support.mjs";
import { format as formatReadability } from "./readability-core.mjs";

test("effective configs enforce quality, imports, hooks and preserve boundaries", async () => {
  for (const workspace of [
    "apps/admin",
    "apps/web",
    "apps/api",
    "packages/shared",
    "packages/db",
    ".",
  ]) {
    const eslint = new ESLint({ cwd: path.join(root, workspace) });
    const file = workspace === "." ? "scripts/fixture.cjs" : "src/fixture.ts";
    const effective = await eslint.calculateConfigForFile(file);
    assert.equal(effective.rules["no-debugger"][0], 2, workspace);
    const source =
      workspace === "."
        ? "missingGlobal();\nconst unused = 1;\n"
        : "export const value: any = 1;\nconst unused = 1;\n";

    const [result] = await eslint.lintText(source, { filePath: file });
    assert.ok(result.errorCount > 0, workspace);

    if (workspace !== ".") {
      assert.equal(effective.rules["import/order"][0], 2);
      assert.equal(effective.rules["import/no-duplicates"][0], 2);
      const [valid] = await eslint.lintText(
        "export function example(_unused: string) { return 1; }",
        { filePath: file },
      );
      assert.equal(valid.errorCount, 0, workspace);
    }

    if (workspace.startsWith("apps/")) {
      const requireConfig = createRequire(
        new URL("../packages/eslint-config/package.json", import.meta.url),
      );
      assert.equal(
        effective.plugins["react-hooks"],
        requireConfig("eslint-plugin-react-hooks"),
        workspace,
      );

      for (const rule of [
        "rules-of-hooks",
        "exhaustive-deps",
        "set-state-in-effect",
        "purity",
      ]) {
        assert.equal(effective.rules[`react-hooks/${rule}`][0], 2, workspace);
      }

      const [violation] = await eslint.lintText(
        `
        import { useEffect, useState } from "react";
        export function EffectFixture() {
          const [value, setValue] = useState(0);
          useEffect(() => setValue(1), []);
          return value;
        }
      `,
        { filePath: file },
      );
      assert.ok(
        violation.messages.some(
          ({ ruleId, severity }) =>
            ruleId === "react-hooks/set-state-in-effect" && severity === 2,
        ),
        workspace,
      );
    }

    if (workspace === "apps/web" || workspace === "packages/shared") {
      assert.equal(effective.rules["no-restricted-imports"][0], 2);
    }
  }
});

test("every workspace runs readability and rejects unbraced control flow in maintained extensions", async () => {
  const { workspaces } = JSON.parse(
    readFileSync(path.join(root, "package.json"), "utf8"),
  );
  const manifests = globSync(
    workspaces.map((pattern) => `${pattern}/package.json`),
    { cwd: root },
  ).sort();
  assert.ok(manifests.length > 0);

  for (const manifest of ["package.json", ...manifests]) {
    const directory = path.dirname(manifest);
    const cwd = path.join(root, directory);
    const eslint = new ESLint({ cwd });
    const config = await eslint.findConfigFile();
    assert.equal(path.dirname(config), cwd, manifest);

    if (directory !== ".") {
      const { scripts } = JSON.parse(
        readFileSync(path.join(root, manifest), "utf8"),
      );
      const readability = path
        .relative(cwd, path.join(root, "scripts/readability.mjs"))
        .replaceAll("\\", "/");
      assert.equal(
        scripts?.lint,
        `node ${readability} --verbose && eslint . --max-warnings 0`,
        manifest,
      );
    }

    for (const extension of [
      "js",
      "jsx",
      "mjs",
      "cjs",
      "ts",
      "tsx",
      "mts",
      "cts",
    ]) {
      const filePath = `src/fixture.${extension}`;
      const jsx = extension.endsWith("x");
      const result = jsx ? "<span />" : "null";
      const source = `function example(items) {
        if (items.length) return ${result};
        for (const item of items) if (item) return ${result};
        return ${result};
      }
      example([]);`;
      const [invalid] = await eslint.lintText(source, { filePath });
      assert.equal(
        invalid.messages.filter(
          ({ ruleId, severity }) => ruleId === "curly" && severity === 2,
        ).length,
        3,
        `${directory}/${filePath}: ${JSON.stringify(invalid.messages)}`,
      );
      const [valid] = await eslint.lintText(
        source
          .replace(
            `if (items.length) return ${result};`,
            `if (items.length) { return ${result}; }`,
          )
          .replace(
            `for (const item of items) if (item) return ${result};`,
            `for (const item of items) { if (item) { return ${result}; } }`,
          ),
        { filePath },
      );
      assert.equal(
        valid.errorCount,
        0,
        `${directory}/${filePath}: ${JSON.stringify(valid.messages)}`,
      );
    }
  }
});

test("admin UI modules cannot import their own umbrella but local and narrow public entries remain valid", async () => {
  const eslint = new ESLint({ cwd: path.join(root, "apps/admin") });

  for (const section of ["components", "primitives", "shell"]) {
    const filePath = `src/ui/${section}/Example/Example.ts`;

    for (const suffix of ["", "/", "/index", "/index.ts", "/index.js"]) {
      const [result] = await eslint.lintText(
        `export { Example } from "@/ui/${section}${suffix}";`,
        { filePath },
      );
      assert.ok(
        result.messages.some(
          (message) => message.ruleId === "no-restricted-imports",
        ),
        `${section}${suffix}`,
      );
    }

    for (const source of ["./Example.types", `@/ui/${section}/OtherModule`]) {
      const [result] = await eslint.lintText(
        `export { Example } from "${source}";`,
        { filePath },
      );
      assert.equal(result.errorCount, 0, `${filePath}: ${source}`);
    }
  }

  const [consumer] = await eslint.lintText(
    'export { EmailField } from "@/ui/components";',
    { filePath: "src/components/auth/Example.ts" },
  );
  assert.equal(
    consumer.errorCount,
    0,
    "existing external umbrella consumers remain supported",
  );
  const web = new ESLint({ cwd: path.join(root, "apps/web") });

  for (const source of ["./PostList", "@/components/public-ui/Container"]) {
    const [result] = await web.lintText(
      `export { Example } from "${source}";`,
      { filePath: "src/components/public-content/Example.ts" },
    );
    assert.equal(result.errorCount, 0, source);
  }

  const [boundary] = await web.lintText(
    'export { Example } from "admin/private";',
    { filePath: "src/components/public-content/Example.ts" },
  );
  assert.ok(
    boundary.messages.some(
      (message) => message.ruleId === "no-restricted-imports",
    ),
  );
});

test("type import grouping and readability boundaries agree without disabling either rule", async () => {
  const eslint = new ESLint({ cwd: path.join(root, "apps/web") });
  const source =
    'import styles from "./styles.module.css";\n\nimport type { ReactNode } from "react";\n\nexport const example = styles;\nexport type Child = ReactNode;\n';
  const [clean] = await eslint.lintText(source, {
    filePath: "src/components/ReadabilityImportFixture.ts",
  });
  assert.equal(clean.errorCount, 0, JSON.stringify(clean.messages));
  assert.equal(formatReadability(source, "fixture.ts"), source);
  const [invalid] = await eslint.lintText(
    source.replace(";\n\nimport type", ";\nimport type"),
    { filePath: "src/components/ReadabilityImportFixture.ts" },
  );
  assert.ok(
    invalid.messages.some((message) => message.ruleId === "import/order"),
  );
});

test("owning lint configs reject incorrect import ordering", async () => {
  for (const workspace of [
    ".",
    "apps/api",
    "apps/admin",
    "apps/web",
    "packages/db",
    "packages/shared",
  ]) {
    const eslint = new ESLint({ cwd: path.join(root, workspace) });
    const filePath =
      workspace === "." ? "scripts/fixture.mjs" : "src/fixture.ts";

    const [invalid] = await eslint.lintText(
      'import z from "z";\nimport a from "a";\n\nexport { z, a };\n',
      { filePath },
    );
    assert.ok(
      invalid.messages.some((message) => message.ruleId === "import/order"),
      workspace,
    );
    const [valid] = await eslint.lintText(
      'import a from "a";\nimport z from "z";\n\nexport { a, z };\n',
      { filePath },
    );
    assert.equal(valid.errorCount, 0, workspace);
  }
});

test("owning lint configs reject focused tests and allow ordinary tests", async () => {
  for (const workspace of [
    ".",
    "apps/api",
    "apps/admin",
    "apps/web",
    "packages/db",
    "packages/shared",
  ]) {
    const eslint = new ESLint({ cwd: path.join(root, workspace) });
    const filePath =
      workspace === "." ? "scripts/fixture.test.mjs" : "src/fixture.test.ts";

    const ordinarySource = `import { describe, it, test } from "node:test";

describe("suite", () => {
  it("case", () => {});
  test("another case", () => {});
});
`;
    const focusedSource = ordinarySource.replaceAll(
      /^(\s*)(describe|it|test)\(/gm,
      "$1$2.only(",
    );

    const [focused] = await eslint.lintText(focusedSource, { filePath });
    assert.deepEqual(
      focused.messages.map(({ ruleId, line }) => [ruleId, line]),
      [
        ["no-restricted-syntax", 3],
        ["no-restricted-syntax", 4],
        ["no-restricted-syntax", 5],
      ],
      workspace,
    );

    const [ordinary] = await eslint.lintText(ordinarySource, { filePath });
    assert.deepEqual(ordinary.messages, [], workspace);
  }
});
