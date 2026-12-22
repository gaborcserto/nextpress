import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { format } from "oxfmt";

import { FormatterFailure, formatFiles } from "./quality-files.mjs";
import { fixture, formatterConfig, root } from "./quality-test-support.mjs";

test("formatter rejects drift, writes only selected paths with spaces, ignores generated files and is stable", (t) => {
  const cwd = fixture(t);
  const source = "export const value={a:1}\n";

  for (const file of ["selected file.ts", "untouched.ts"]) {
    writeFileSync(path.join(cwd, file), source);
  }

  mkdirSync(path.join(cwd, "generated"));
  writeFileSync(path.join(cwd, "generated/client.ts"), source);
  assert.throws(
    () => formatFiles(["selected file.ts"], { cwd }),
    /check failed/,
  );
  assert.equal(
    readFileSync(path.join(cwd, "selected file.ts"), "utf8"),
    source,
  );
  formatFiles(["selected file.ts", "generated/client.ts", "deleted.ts"], {
    cwd,
    write: true,
  });
  const once = readFileSync(path.join(cwd, "selected file.ts"), "utf8");
  formatFiles(["selected file.ts"], { cwd, write: true });
  formatFiles(["selected file.ts"], { cwd });
  assert.equal(readFileSync(path.join(cwd, "selected file.ts"), "utf8"), once);
  assert.equal(readFileSync(path.join(cwd, "untouched.ts"), "utf8"), source);
  assert.equal(
    readFileSync(path.join(cwd, "generated/client.ts"), "utf8"),
    source,
  );
  assert.deepEqual(formatFiles([], { cwd, write: true }), []);
});

test("formatter skips lockfiles and ignored files while checking eligible files", (t) => {
  const cwd = fixture(t);
  mkdirSync(path.join(cwd, "generated"));
  writeFileSync(path.join(cwd, ".gitignore"), "ignored.json\n");
  writeFileSync(path.join(cwd, ".prettierignore"), "also-ignored.json\n");
  const ignored = [
    "package-lock.json",
    "generated/client.ts",
    "ignored.json",
    "also-ignored.json",
  ];

  for (const file of ignored) {
    writeFileSync(path.join(cwd, file), "invalid content");
    assert.deepEqual(formatFiles([file], { cwd, write: true }), []);
    assert.deepEqual(formatFiles([file], { cwd }), []);
  }

  writeFileSync(path.join(cwd, "source.ts"), "export const value={a:1}\n");
  assert.throws(
    () => formatFiles([...ignored, "source.ts"], { cwd }),
    /check failed/,
  );
  assert.deepEqual(
    formatFiles([...ignored, "source.ts"], { cwd, write: true }),
    ["source.ts"],
  );
  assert.equal(
    readFileSync(path.join(cwd, "package-lock.json"), "utf8"),
    "invalid content",
  );
});

test("formatter supports required languages and preserves directives, import order and JSX text", async () => {
  const samples = {
    "page.tsx":
      '"use client";\nimport Z from "z";\nimport A from "a";\nexport default function Page(){return <div><span>Hello world</span></div>}\n',
    "layout.tsx":
      'import "./z.css";\nimport "./a.css";\nexport default async function Layout(){return <html><body>Text</body></html>}\n',
    "route.ts":
      '"use server";\nexport async function action(){return {ok:true}}\n',
    "test.jsx": "export const X=()=> <div>hello</div>\n",
    "test.js": "export const x={a:1}\n",
    "test.mts": "export const x={a:1}\n",
    "test.cts": "export const x={a:1}\n",
    "config.jsonc": '{// comment\n"x":1}\n',
    "doc.md": "# Heading\n\ntext   \n",
    "doc.mdx": "# Heading\n\ntext   \n",
    "index.html": "<div><span>Text</span></div>",
    "test.mjs": "export const x={a:1}\n",
    "test.cjs": "module.exports={x:1}\n",
    "test.css": ".x{color:red;margin:0 1px}\n",
    "test.scss": "$color:red;.x{color:$color;&:hover{color:blue}}\n",
    "config.json": '{"b":1,"a":2}\n',
    "package.json": '{"version":"1.0.0","name":"example"}\n',
    "config.yml": "name: test\nitems: [one,two]\n",
  };

  for (const [file, source] of Object.entries(samples)) {
    const once = await format(file, source, formatterConfig);
    assert.deepEqual(once.errors, [], file);
    const twice = await format(file, once.code, formatterConfig);
    assert.equal(twice.code, once.code, file);
    assert.ok(!once.code.includes("\r"), file);

    if (source.startsWith('"use ')) {
      assert.ok(once.code.startsWith(source.split("\n")[0]));
    }

    if (file === "page.tsx") {
      assert.ok(once.code.indexOf('from "z"') < once.code.indexOf('from "a"'));
      assert.ok(once.code.includes("Hello world"));
    }

    if (file === "layout.tsx") {
      assert.ok(
        once.code.indexOf('"./z.css"') < once.code.indexOf('"./a.css"'),
      );
    }

    if (file === "package.json") {
      assert.ok(once.code.indexOf('"version"') < once.code.indexOf('"name"'));
    }
  }
});

test("invalid revisions and implicit full writes fail without touching files", () => {
  for (const args of [
    ["--format", "--full"],
    ["--format", "--base"],
    ["--format-check", "--base"],
    ["--format", "--base", "invalid-revision"],
    ["--format-check", "--ci"],
  ]) {
    const result = spawnSync(
      process.execPath,
      ["scripts/check-changed.mjs", ...args],
      {
        cwd: root,
        env: { ...process.env, BASE_SHA: "invalid-revision" },
        encoding: "utf8",
      },
    );
    assert.notEqual(result.status, 0, args.join(" "));
  }
});

test("formatting drift is a reported failure, not an internal crash", (t) => {
  const directory = mkdtempSync(path.join(tmpdir(), "nextpress-format-drift-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const drifted = path.join(directory, "drifted.ts");
  writeFileSync(drifted, "export const value={a:1}\n");

  assert.throws(
    () => formatFiles([drifted], { cwd: root }),
    (error) =>
      error instanceof FormatterFailure && /check failed/.test(error.message),
  );

  const result = spawnSync(
    process.execPath,
    ["scripts/check-changed.mjs", "--format-check", "--files", drifted],
    { cwd: root, encoding: "utf8" },
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Formatting check failed \(1\)\./);
  assert.doesNotMatch(result.stderr, /at formatFiles|Node\.js v/);
});

test("formatter checks Markdown and typed module extensions rather than skipping them", (t) => {
  const cwd = fixture(t);

  for (const file of [
    "fixture.md",
    "fixture.mdx",
    "fixture.mts",
    "fixture.cts",
    "fixture.jsonc",
    "fixture.html",
  ]) {
    const source =
      file.endsWith("md") || file.endsWith("mdx")
        ? "# Heading\n\ntext   \n"
        : file.endsWith("jsonc")
          ? '{"x":1}\n'
          : file.endsWith("html")
            ? "<div><span>Text</span></div>"
            : "export const x={a:1}\n";
    writeFileSync(path.join(cwd, file), source);
    assert.throws(() => formatFiles([file], { cwd }), /check failed/, file);
    formatFiles([file], { cwd, write: true });
    formatFiles([file], { cwd });
  }
});

test("formatter writes stabilize nested mock calls before reporting success", (t) => {
  const cwd = fixture(t);
  const file = "fixture.ts";
  writeFileSync(
    path.join(cwd, file),
    'describe("Breadcrumbs", () => {\n  it("shows title", async () => {\n    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ item: { title } }) }));\n  });\n});\n',
  );
  formatFiles([file], { cwd, write: true });
  const once = readFileSync(path.join(cwd, file), "utf8");
  formatFiles([file], { cwd });
  formatFiles([file], { cwd, write: true });
  assert.equal(readFileSync(path.join(cwd, file), "utf8"), once);
});
