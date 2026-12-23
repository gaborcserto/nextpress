import { describe, expect, it } from "vitest";

import {
  db,
  cookie,
  http,
  httpFrom,
  seed,
  load,
  command,
  withUserRole,
} from "./private-draft-rehearsal-fixtures";

export function registerPublication() {
  describe("Private draft HTTP publication and scheduling", () => {
    it.each(["PAGE", "POST"] as const)(
      "publishes and manages %s schedules through authenticated HTTP",
      async (kind) => {
        const source = await seed(kind);
        const path = `/api/private-drafts/${source.id}`;
        const publicPath = `/api/public/${kind === "PAGE" ? "pages" : "posts"}/${source.slug}`;

        await publishThroughHttp(source.id, path, publicPath);
        await cycleSchedules(source.id, path, publicPath);
        await expectExecutionRefused(source.id, path);
      },
      30000,
    );

    it("executes a due release through the secured ADMIN HTTP entry point", async () => {
      await withUserRole("b04-admin", () => executeDueReleaseThroughAdmin());
    }, 30000);
  });
}

async function publishThroughHttp(
  sourceId: string,
  path: string,
  publicPath: string,
) {
  expect(
    (
      await http(
        path,
        "PUT",
        command(await load(sourceId), { title: "HTTP publication" }),
      )
    ).status,
  ).toBe(200);
  const publish = {
    ...command(await load(sourceId)),
    operation: "PUBLISH",
  };
  expect((await http(path, "PUT", publish, "")).status).toBe(401);
  expect(
    (await httpFrom("https://untrusted.invalid")(path, "PUT", publish, cookie))
      .status,
  ).toBe(403);
  const accepted = await http(path, "PUT", publish);
  expect(accepted.status).toBe(200);
  const receipt = await accepted.json();
  expect(await (await http(path, "PUT", publish)).json()).toEqual(receipt);
  expect(
    (await db.page.findUniqueOrThrow({ where: { id: sourceId } })).title,
  ).toBe("HTTP publication");
  expect(
    await (await http(publicPath, "GET", undefined, "")).json(),
  ).toMatchObject({ title: "HTTP publication" });
}

async function cycleSchedules(
  sourceId: string,
  path: string,
  publicPath: string,
) {
  for (const operation of [
    "SCHEDULE",
    "SCHEDULE",
    "CANCEL_SCHEDULE",
    "UNPUBLISH",
    "PUBLISH",
  ] as const) {
    const request = {
      ...command(await load(sourceId)),
      operation,
      ...(operation === "SCHEDULE"
        ? { scheduledFor: new Date(Date.now() + 60000).toISOString() }
        : {}),
    };
    const response = await http(path, "PUT", request);
    expect(response.status).toBe(200);
    expect((await http(publicPath, "GET", undefined, "")).status).toBe(
      operation === "UNPUBLISH" ? 404 : 200,
    );
  }
}

async function expectExecutionRefused(sourceId: string, path: string) {
  expect((await http("/api/private-drafts/execute", "POST", {})).status).toBe(
    403,
  );
  expect(
    (
      await http(path, "PUT", {
        ...command(await load(sourceId)),
        operation: "EXECUTE",
      })
    ).status,
  ).toBe(409);
  expect((await load(sourceId)).aggregate.release?.state).toBe("CANCELLED");
}

async function executeDueReleaseThroughAdmin() {
  const source = await seed("PAGE");
  const path = `/api/private-drafts/${source.id}`;
  expect(
    (
      await http(
        path,
        "PUT",
        command(await load(source.id), { title: "Scheduled HTTP" }),
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await http(path, "PUT", {
        ...command(await load(source.id)),
        operation: "SCHEDULE",
        scheduledFor: new Date(Date.now() + 1000).toISOString(),
      })
    ).status,
  ).toBe(200);
  await new Promise((done) => setTimeout(done, 1100));
  const response = await http("/api/private-drafts/execute", "POST", {});
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    results: expect.arrayContaining([
      { pageId: source.id, outcome: "executed" },
    ]),
  });
  const executed = await db.page.findUniqueOrThrow({
    where: { id: source.id },
  });
  expect(executed.title).toBe("Scheduled HTTP");
  expect((await http("/api/private-drafts/execute", "POST", {})).status).toBe(
    200,
  );
  expect(await db.page.findUniqueOrThrow({ where: { id: source.id } })).toEqual(
    executed,
  );
}
