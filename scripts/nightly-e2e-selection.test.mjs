import assert from "node:assert/strict";
import test from "node:test";

import { shouldRunNightlyE2e } from "./nightly-e2e-selection.mjs";

const successfulFunctional = { conclusion: "success", group: "functional" };

test("nightly skips only unchanged commits after successful equivalent coverage", () => {
  assert.equal(
    shouldRunNightlyE2e({
      previousRun: successfulFunctional,
      changedGroups: [],
    }),
    false,
  );
  assert.equal(
    shouldRunNightlyE2e({
      previousRun: { conclusion: "success", group: "full" },
      changedGroups: [],
    }),
    false,
  );
});

test("nightly reruns changes, failed or cancelled runs, and uncertain state", () => {
  for (const previousRun of [
    null,
    undefined,
    { conclusion: "failure", group: "functional" },
    { conclusion: "cancelled", group: "functional" },
    { conclusion: "success", group: "smoke" },
  ]) {
    assert.equal(
      shouldRunNightlyE2e({ previousRun, changedGroups: [] }),
      true,
      JSON.stringify(previousRun),
    );
  }

  assert.equal(
    shouldRunNightlyE2e({
      previousRun: successfulFunctional,
      changedGroups: ["smoke"],
    }),
    true,
  );
});
