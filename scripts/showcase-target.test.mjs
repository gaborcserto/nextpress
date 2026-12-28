import assert from "node:assert/strict";
import { test } from "node:test";

import { assertLocalShowcaseTarget, optionValue } from "./showcase/target.mjs";

const local = "http://localhost:49101";

test("showcase seed refuses production even when the opt-in flag is set", () => {
  assert.throws(
    () =>
      assertLocalShowcaseTarget({
        environment: { NODE_ENV: "production", ALLOW_SHOWCASE_SEED: "true" },
        adminOrigin: local,
        requireSeedFlag: true,
      }),
    /disabled when NODE_ENV is production/,
  );
});

test("showcase seed refuses to write without the explicit opt-in flag", () => {
  assert.throws(
    () =>
      assertLocalShowcaseTarget({
        environment: {},
        adminOrigin: local,
        requireSeedFlag: true,
      }),
    /Set ALLOW_SHOWCASE_SEED=true/,
  );
});

test("showcase capture does not require the seed opt-in flag", () => {
  assert.doesNotThrow(() =>
    assertLocalShowcaseTarget({
      environment: {},
      adminOrigin: local,
      requireSeedFlag: false,
    }),
  );
});

test("showcase tools refuse a non-local Admin origin", () => {
  assert.throws(
    () =>
      assertLocalShowcaseTarget({
        environment: { ALLOW_SHOWCASE_SEED: "true" },
        adminOrigin: "https://admin.example.com",
        requireSeedFlag: true,
      }),
    /only run against a local Admin origin/,
  );
});

test("showcase tools accept loopback Admin origins", () => {
  for (const origin of ["http://127.0.0.1:49401", "http://[::1]:49401"]) {
    assert.doesNotThrow(() =>
      assertLocalShowcaseTarget({
        environment: { ALLOW_SHOWCASE_SEED: "true" },
        adminOrigin: origin,
        requireSeedFlag: true,
      }),
    );
  }
});

test("option values come from --name=value or --name value, with a fallback", () => {
  assert.equal(
    optionValue(
      ["node", "seed.mjs", "--admin-origin=http://localhost:49401"],
      "--admin-origin",
      "x",
    ),
    "http://localhost:49401",
  );
  assert.equal(
    optionValue(
      ["node", "seed.mjs", "--admin-origin", "http://localhost:49401"],
      "--admin-origin",
      "x",
    ),
    "http://localhost:49401",
  );
  assert.equal(
    optionValue(
      ["node", "seed.mjs"],
      "--admin-origin",
      "http://localhost:49101",
    ),
    "http://localhost:49101",
  );
});
