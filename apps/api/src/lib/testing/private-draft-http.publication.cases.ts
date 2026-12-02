import { describe, expect, it } from "vitest";

import {
  db,
  cookie,
  http,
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
        expect(
          (
            await http(
              path,
              "PUT",
              command(await load(source.id), { title: "HTTP publication" }),
            )
          ).status,
        ).toBe(200);
        const publish = {
          ...command(await load(source.id)),
          operation: "PUBLISH",
        };
        expect((await http(path, "PUT", publish, "")).status).toBe(401);
        expect(
          (
            await http(
              path,
              "PUT",
              publish,
              cookie,
              "https://untrusted.invalid",
            )
          ).status,
        ).toBe(403);
        const accepted = await http(path, "PUT", publish);
        expect(accepted.status).toBe(200);
        const receipt = await accepted.json();
        expect(await (await http(path, "PUT", publish)).json()).toEqual(
          receipt,
        );
        expect(
          (await db.page.findUniqueOrThrow({ where: { id: source.id } })).title,
        ).toBe("HTTP publication");
        expect(
          await (await http(publicPath, "GET", undefined, "")).json(),
        ).toMatchObject({ title: "HTTP publication" });

        for (const operation of [
          "SCHEDULE",
          "SCHEDULE",
          "CANCEL_SCHEDULE",
          "UNPUBLISH",
          "PUBLISH",
        ] as const) {
          const request = {
            ...command(await load(source.id)),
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

        expect(
          (await http("/api/private-drafts/execute", "POST", {})).status,
        ).toBe(403);
        expect(
          (
            await http(path, "PUT", {
              ...command(await load(source.id)),
              operation: "EXECUTE",
            })
          ).status,
        ).toBe(409);
        expect((await load(source.id)).aggregate.release?.state).toBe(
          "CANCELLED",
        );
      },
      30000,
    );

    it("executes a due release through the secured ADMIN HTTP entry point", async () => {
      await withUserRole("b04-admin", async () => {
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
        expect(
          (await http("/api/private-drafts/execute", "POST", {})).status,
        ).toBe(200);
        expect(
          await db.page.findUniqueOrThrow({ where: { id: source.id } }),
        ).toEqual(executed);
      });
    }, 30000);
  });
}
