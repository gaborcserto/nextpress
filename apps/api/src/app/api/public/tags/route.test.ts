import { PublicTagBatchSchema } from "@nextpress/shared/api-contracts";
import { beforeEach, expect, it, vi } from "vitest";

const { count, findMany } = vi.hoisted(() => ({
  count: vi.fn(),
  findMany: vi.fn(),
}));
vi.mock("@nextpress/db", () => ({
  prisma: { taxonomy: { count, findMany } },
}));

import { GET } from "./route";

const tag = {
  slug: "accessibility",
  name: "Accessibility",
  id: "private-id",
  _count: { pages: 3 },
};

const request = (query = "") =>
  new Request(`http://localhost/api/public/tags${query}`);

beforeEach(() => {
  vi.resetAllMocks();
  findMany.mockResolvedValue([tag]);
  count.mockResolvedValue(1);
});

it("lists published tags with visible post counts, without private identifiers", async () => {
  const response = await GET(request("?limit=2&offset=4"));
  const body = await response.json();
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(PublicTagBatchSchema.safeParse(body).success).toBe(true);
  expect(JSON.stringify(body)).not.toContain("private-id");
  expect(body).toEqual({
    tags: [
      {
        type: "TAG",
        slug: "accessibility",
        name: "Accessibility",
        postCount: 3,
      },
    ],
    hasMore: false,
    total: 1,
  });
});

it("counts and lists only tags with publicly visible posts, using the shared publication boundary", async () => {
  await GET(request("?limit=2&offset=4"));

  const publishedPosts = {
    type: "POST",
    status: "PUBLISHED",
    publishedAt: { not: null, lte: expect.any(Date) },
  };
  const where = {
    type: "TAG",
    pages: { some: { page: publishedPosts } },
  };
  expect(findMany).toHaveBeenCalledWith({
    where,
    orderBy: { slug: "asc" },
    take: 3,
    skip: 4,
    select: {
      slug: true,
      name: true,
      _count: { select: { pages: { where: { page: publishedPosts } } } },
    },
  });
  expect(count).toHaveBeenCalledWith({ where });
});

it.each([
  "?limit=0",
  "?limit=51",
  "?offset=100001",
  "?limit=2&limit=3",
  "?limit=NaN",
  "?offset=-1",
  "?internal=true",
])("rejects invalid pagination %s", async (query) => {
  expect((await GET(request(query))).status).toBe(400);
  expect(findMany).not.toHaveBeenCalled();
});

it("reports whether another bounded batch exists and the total number of tags", async () => {
  findMany.mockResolvedValueOnce(
    Array.from({ length: 13 }, (_, index) => ({
      ...tag,
      slug: `tag-${index}`,
    })),
  );
  count.mockResolvedValueOnce(13);

  const batch = await (await GET(request("?limit=12"))).json();

  expect(batch.tags).toHaveLength(12);
  expect(batch.hasMore).toBe(true);
  expect(batch.total).toBe(13);
});

it("returns a real empty result and never exposes database failures", async () => {
  findMany.mockResolvedValueOnce([]);
  count.mockResolvedValueOnce(0);
  expect(await (await GET(request())).json()).toEqual({
    tags: [],
    hasMore: false,
    total: 0,
  });

  findMany.mockRejectedValueOnce(new Error("private-db-info"));
  const response = await GET(request());
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("private-db-info");
});
