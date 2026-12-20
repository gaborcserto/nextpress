import { PublicCategoryBatchSchema } from "@nextpress/shared/api-contracts";
import { beforeEach, expect, it, vi } from "vitest";

const { count, findMany } = vi.hoisted(() => ({
  count: vi.fn(),
  findMany: vi.fn(),
}));
vi.mock("@nextpress/db", () => ({
  prisma: { taxonomy: { count, findMany } },
}));

import { GET } from "./route";

const category = {
  slug: "news",
  name: "News",
  id: "private-id",
  _count: { pages: 2 },
};

const request = (query = "") =>
  new Request(`http://localhost/api/public/categories${query}`);

beforeEach(() => {
  vi.resetAllMocks();
  findMany.mockResolvedValue([category]);
  count.mockResolvedValue(1);
});

it("lists categories with published post counts, scoped to CATEGORY definitions", async () => {
  const response = await GET(request());
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(PublicCategoryBatchSchema.safeParse(body).success).toBe(true);
  expect(JSON.stringify(body)).not.toContain("private-id");
  expect(body).toEqual({
    categories: [
      { type: "CATEGORY", slug: "news", name: "News", postCount: 2 },
    ],
    hasMore: false,
    total: 1,
  });
  expect(findMany.mock.lastCall?.[0]).toMatchObject({
    where: { type: "CATEGORY" },
  });
});

it("rejects unknown and malformed pagination before querying", async () => {
  expect((await GET(request("?type=TAG"))).status).toBe(400);
  expect((await GET(request("?limit=500"))).status).toBe(400);
  expect(findMany).not.toHaveBeenCalled();
});

it("never exposes database failures", async () => {
  findMany.mockRejectedValueOnce(new Error("private-db-info"));
  const response = await GET(request());

  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("private-db-info");
});
