import { WorkingAggregateEnvelopeSchema } from "@nextpress/shared/working-aggregate";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  tagId,
  db,
  cookie,
  httpFrom,
  http,
  seed,
  load,
  command,
  withUserRole,
  withPageAuthor,
} from "./private-draft-rehearsal-fixtures";

type SeededPage = Awaited<ReturnType<typeof seed>>;
type DraftState = Awaited<ReturnType<typeof load>>;
type PageKind = "PAGE" | "POST";
type LegacyRevision = Awaited<ReturnType<typeof db.pageRevision.create>>;

export function registerHistory() {
  describe("Private draft HTTP save and history", () => {
    it.each(["PAGE", "POST"] as const)(
      "saves and replays private %s edits without exposing them publicly",
      async (kind) => saveAndReplayPrivateEdit(kind),
      60000,
    );

    it.each(["PAGE", "POST"] as const)(
      "resets and restores %s while retaining immutable history",
      async (kind) => resetAndRestorePrivateDraft(kind),
      60000,
    );

    it.each(["PAGE", "POST"] as const)(
      "restores legacy %s through real sessions with replay and access refusal",
      async (kind) => restoreLegacyPrivateDraft(kind),
      60000,
    );

    it(
      "enforces anonymous, CSRF, ownership and current role boundaries through actual sessions",
      () => expectSessionBoundaries(),
      60000,
    );

    it(
      "detects live-source drift and permits only an explicit CAS reset",
      () => expectSourceDriftRefusal(),
      60000,
    );
  });
}

async function resetToPublicOriginal(page: SeededPage, saved: DraftState) {
  const reset = await http(`/api/private-drafts/${page.id}`, "PUT", {
    ...command(saved),
    operation: "RESET",
  });
  expect(reset.status).toBe(200);
  expect(
    WorkingAggregateEnvelopeSchema.parse(await reset.json()).aggregate.snapshot
      .fields.title,
  ).toBe("Public original");
  expect(await db.nPWorkingRevision.count({ where: { pageId: page.id } })).toBe(
    2,
  );
  const resetState = await load(page.id);
  expect(resetState.history).toEqual([
    { version: 2, title: "Public original" },
    { version: 1, title: "Private HTTP title" },
  ]);

  return resetState;
}

async function restoreRecordedVersion(
  page: SeededPage,
  saved: DraftState,
  resetState: DraftState,
) {
  const restoreInput = {
    ...command(resetState),
    operation: "RESTORE",
    restoreVersion: 1,
  };
  const restored = await http(
    `/api/private-drafts/${page.id}`,
    "PUT",
    restoreInput,
  );
  expect(restored.status).toBe(200);
  const restoredBody = await restored.json();
  const recovered =
    WorkingAggregateEnvelopeSchema.parse(restoredBody).aggregate;
  const { savedAt: originalTime, ...originalAggregate } = saved.aggregate;
  const { savedAt: recoveryTime, ...recoveredAggregate } = recovered;
  expect(recoveredAggregate).toEqual(originalAggregate);
  expect(Date.parse(recoveryTime ?? "")).toBeGreaterThanOrEqual(
    Date.parse(originalTime ?? ""),
  );
  expect(
    await (
      await http(`/api/private-drafts/${page.id}`, "PUT", restoreInput)
    ).json(),
  ).toEqual(restoredBody);
  expect(await db.nPWorkingRevision.count({ where: { pageId: page.id } })).toBe(
    3,
  );
  expect(await db.page.findUnique({ where: { id: page.id } })).toEqual(page);
  expect(
    await db.contentEditorialState.findUnique({
      where: { pageId: page.id },
    }),
  ).toBeNull();
}

async function restoreLegacyThroughSessions(
  page: SeededPage,
  historical: LegacyRevision,
) {
  const input = {
    ...command(await load(page.id)),
    operation: "RESTORE_LEGACY",
    legacyRevisionId: historical.id,
  };
  const path = `/api/private-drafts/${page.id}`;
  expect((await http(path, "PUT", input, "")).status).toBe(401);
  expect(
    (await httpFrom("https://untrusted.invalid")(path, "PUT", input, cookie))
      .status,
  ).toBe(403);
  const accepted = await http(path, "PUT", input);
  expect(accepted.status).toBe(200);
  const result = WorkingAggregateEnvelopeSchema.parse(await accepted.json());
  expect(result.aggregate.snapshot.fields.title).toBe(historical.title);
  expect(await (await http(path, "PUT", input)).json()).toEqual(result);
  expect(
    (await http(path, "PUT", { ...input, legacyRevisionId: "other" })).status,
  ).toBe(409);
  await withPageAuthor(page.id, null, async () => {
    expect((await http(path, "PUT", input)).status).toBe(404);
  });
  await withUserRole("b04-subscriber", async () => {
    expect((await http(path, "PUT", input)).status).toBe(403);
  });
}

async function saveAndReplayPrivateEdit(kind: PageKind) {
  const page = await seed(kind);
  const initial = await load(page.id);
  expect(initial.version).toBe(0);
  expect(initial.tagLabels).toEqual([
    { id: tagId, name: "Rehearsal tag", slug: tagId },
  ]);
  const input = command(initial, { title: "Private HTTP title" });

  const first = await http(`/api/private-drafts/${page.id}`, "PUT", input);
  expect(first.status).toBe(200);
  const saved = WorkingAggregateEnvelopeSchema.parse(await first.json());
  expect(first.headers.get("cache-control")).toContain("no-store");
  const publicResponse = await http(
    `/api/public/${kind === "PAGE" ? "pages" : "posts"}/${page.slug}`,
    "GET",
    undefined,
    "",
  );
  expect(publicResponse.status).toBe(200);
  const publicBody = await publicResponse.text();
  expect(publicBody).toContain("Public original");
  expect(publicBody).not.toContain("Private HTTP title");
  expect(saved.aggregate.snapshot.fields.title).toBe("Private HTTP title");
  expect(saved.aggregate.snapshot.fields.eventLocation).toBe(
    "Historical location",
  );
  const replay = await http(`/api/private-drafts/${page.id}`, "PUT", input);
  expect(await replay.json()).toEqual(saved);
  expect((await load(page.id)).aggregate).toEqual(saved.aggregate);
  expect(
    (
      await http(`/api/private-drafts/${page.id}`, "PUT", {
        ...input,
        requestId: randomUUID(),
      })
    ).status,
  ).toBe(409);
}

async function expectSessionBoundaries() {
  const page = await seed("PAGE");
  const initial = await load(page.id);
  expect(
    (
      await http(
        `/api/private-drafts/${page.id}`,
        "PUT",
        command(initial, { title: "Retained private history" }),
      )
    ).status,
  ).toBe(200);
  const restore = {
    ...command(await load(page.id)),
    operation: "RESTORE",
    restoreVersion: 1,
  };
  expect(
    (await http(`/api/private-drafts/${page.id}`, "GET", undefined, "")).status,
  ).toBe(401);
  expect(
    (
      await httpFrom("https://evil.invalid")(
        `/api/private-drafts/${page.id}`,
        "PUT",
        {},
        cookie,
      )
    ).status,
  ).toBe(403);
  await withPageAuthor(page.id, null, async () => {
    expect((await http(`/api/private-drafts/${page.id}`)).status).toBe(404);
    expect(
      (await http(`/api/private-drafts/${page.id}`, "PUT", restore)).status,
    ).toBe(404);
  });
  await withUserRole("b04-subscriber", async () => {
    expect((await http(`/api/private-drafts/${page.id}`)).status).toBe(403);
    expect(
      (await http(`/api/private-drafts/${page.id}`, "PUT", restore)).status,
    ).toBe(403);
  });
}

async function expectSourceDriftRefusal() {
  const page = await seed("PAGE");
  const initial = await load(page.id);
  expect(
    (
      await http(
        `/api/private-drafts/${page.id}`,
        "PUT",
        command(initial, { title: "Private" }),
      )
    ).status,
  ).toBe(200);
  await db.page.update({
    where: { id: page.id },
    data: { title: "Live changed" },
  });
  const current = await load(page.id);

  const refused = await http(
    `/api/private-drafts/${page.id}`,
    "PUT",
    command(current, { title: "Stale" }),
  );
  expect(refused.status).toBe(409);
  expect(await refused.json()).toMatchObject({
    code: "SOURCE_VERSION_CONFLICT",
  });
  expect(
    (
      await http(`/api/private-drafts/${page.id}`, "PUT", {
        ...command(current),
        expectedSourceVersion: current.currentSourceVersion,
        operation: "RESET",
      })
    ).status,
  ).toBe(200);
}

async function resetAndRestorePrivateDraft(kind: PageKind) {
  const page = await seed(kind);

  const first = await http(
    `/api/private-drafts/${page.id}`,
    "PUT",
    command(await load(page.id), { title: "Private HTTP title" }),
  );
  expect(first.status).toBe(200);
  const saved = WorkingAggregateEnvelopeSchema.parse(await first.json());

  const resetState = await resetToPublicOriginal(page, saved);
  await restoreRecordedVersion(page, saved, resetState);
}

async function restoreLegacyPrivateDraft(kind: PageKind) {
  const page = await seed(kind);

  const historical = await db.pageRevision.create({
    data: {
      pageId: page.id,
      title: "HTTP legacy title",
      slug: page.slug,
      content: page.content,
      layout: page.layout,
      status: "DRAFT",
    },
  });
  await restoreLegacyThroughSessions(page, historical);

  expect(
    await db.pageRevision.findUnique({ where: { id: historical.id } }),
  ).toEqual(historical);
  const publicResponse = await http(
    `/api/public/${kind === "PAGE" ? "pages" : "posts"}/${page.slug}`,
    "GET",
    undefined,
    "",
  );
  expect(await publicResponse.text()).not.toContain(historical.title);
}
