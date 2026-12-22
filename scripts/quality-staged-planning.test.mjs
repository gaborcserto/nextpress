import assert from "node:assert/strict";
import test from "node:test";

import { projectTests } from "./test-staged.mjs";

test("staged test planning follows manifest dependencies and bounds rename fallback", () => {
  const testScript = { test: "vitest run" };
  const manifests = new Map([
    [
      "apps/admin",
      { name: "admin", scripts: testScript, dependencies: { bridge: "*" } },
    ],
    ["apps/web", { name: "web", scripts: testScript }],
    ["packages/bridge", { name: "bridge", dependencies: { shared: "*" } }],
    ["packages/shared", { name: "shared", scripts: testScript }],
  ]);
  const oldEditor = "apps/admin/src/components/admin/PostForm/PostForm.tsx";
  const movedEditor = "apps/admin/src/features/posts/PostForm/PostForm.tsx";
  const renamed = projectTests(
    [
      { status: "D", file: oldEditor },
      { status: "A", file: movedEditor },
    ],
    manifests,
  );
  assert.equal(renamed.length, 1);
  const [admin] = renamed;
  assert.equal(admin.directory, "apps/admin");
  assert.equal(admin.fallback.file, oldEditor);
  assert.deepEqual(admin.related, [
    oldEditor,
    movedEditor,
    "apps/admin/src/lib/api/boundary.test.ts",
  ]);
  assert.deepEqual(
    projectTests(
      [{ status: "A", file: "packages/shared/src/new.ts" }],
      manifests,
    ).map(({ directory, fallback }) => [directory, fallback]),
    [
      ["apps/admin", undefined],
      ["packages/shared", undefined],
    ],
  );
});

test("staged planning retains a DB project and falls back for non-module inputs", () => {
  const manifests = new Map([
    [
      "apps/api",
      {
        name: "api",
        scripts: { test: "vitest run" },
        dependencies: { db: "*" },
      },
    ],
    ["packages/db", { name: "db", scripts: { test: "vitest run" } }],
  ]);
  const dbSource = { status: "M", file: "packages/db/src/client.ts" };
  const schema = { status: "M", file: "packages/db/prisma/schema.prisma" };
  const config = { status: "M", file: "apps/api/vitest.config.mts" };

  assert.deepEqual(
    projectTests([dbSource], manifests).map(({ directory, fallback }) => [
      directory,
      fallback,
    ]),
    [
      ["apps/api", undefined],
      ["packages/db", undefined],
    ],
  );
  assert.deepEqual(
    projectTests([schema], manifests).map(({ directory, fallback }) => [
      directory,
      fallback,
    ]),
    [
      ["apps/api", schema],
      ["packages/db", schema],
    ],
  );
  assert.deepEqual(
    projectTests([config], manifests).map(({ directory, fallback }) => [
      directory,
      fallback,
    ]),
    [["apps/api", config]],
  );
});
