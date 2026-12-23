import { beforeEach, describe, expect, it, vi } from "vitest";

const { findFirst } = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@nextpress/db", () => ({
  prisma: { page: { findFirst, findMany: vi.fn() } },
}));

import {
  adjacentPublishedPostOrder,
  adjacentPublishedPostWhere,
  getPublishedPostNeighbours,
} from "./public-listings.server";

type Row = {
  slug: string;
  title: string;
  type: "POST" | "PAGE";
  status: "PUBLISHED" | "DRAFT";
  publishedAt: Date | null;
};

const now = new Date("2026-06-01T12:00:00Z");

/**
 * Evaluates the criteria the adjacent query sends to Prisma. It supports only the operators the
 * builders use, so the test checks the same ordering the database applies without a database.
 */
function matches(row: Row, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === "OR") {
      return (condition as Record<string, unknown>[]).some((branch) =>
        matches(row, branch),
      );
    }

    const value = row[key as keyof Row];

    if (
      condition === null ||
      typeof condition !== "object" ||
      condition instanceof Date
    ) {
      return value instanceof Date
        ? value.getTime() === (condition as Date).getTime()
        : value === condition;
    }

    return Object.entries(condition as Record<string, unknown>).every(
      ([operator, operand]) => {
        if (operator === "not") {
          return operand === null ? value !== null : value !== operand;
        }

        if (value === null || value === undefined) {
          return false;
        }

        const left = value instanceof Date ? value.getTime() : value;
        const right = operand instanceof Date ? operand.getTime() : operand;

        const comparable = right as number | string;

        if (operator === "lte") {
          return left <= comparable;
        }

        if (operator === "gt") {
          return left > comparable;
        }

        if (operator === "lt") {
          return left < comparable;
        }

        throw new Error(`Unsupported operator ${operator}`);
      },
    );
  });
}

function firstMatch(
  rows: Row[],
  where: Record<string, unknown>,
  orderBy: Record<string, "asc" | "desc">[],
): Row | null {
  const compare = (a: Row, b: Row) => {
    for (const rule of orderBy) {
      const [key, direction] = Object.entries(rule)[0];
      const left = a[key as keyof Row];
      const right = b[key as keyof Row];
      const l = left instanceof Date ? left.getTime() : left;
      const r = right instanceof Date ? right.getTime() : right;

      if (l !== r) {
        const ascending = l! < r! ? -1 : 1;

        return direction === "asc" ? ascending : -ascending;
      }
    }

    return 0;
  };

  return rows.filter((row) => matches(row, where)).sort(compare)[0] ?? null;
}

/** The public list order: newest first, slug ascending for identical timestamps. */
function publicList(rows: Row[]) {
  return rows
    .filter((row) => row.type === "POST" && row.status === "PUBLISHED")
    .filter((row) => row.publishedAt !== null && row.publishedAt <= now)
    .sort(
      (a, b) =>
        b.publishedAt!.getTime() - a.publishedAt!.getTime() ||
        a.slug.localeCompare(b.slug),
    );
}

function corpus(count: number): Row[] {
  const posts: Row[] = Array.from({ length: count }, (_, index) => ({
    slug: `story-${String(index).padStart(3, "0")}`,
    title: `Story ${index}`,
    type: "POST",
    status: "PUBLISHED",
    // Three stories share each timestamp so the slug tie-breaker is exercised.
    publishedAt: new Date(
      Date.UTC(2020, 0, 1) + Math.floor(index / 3) * 86_400_000,
    ),
  }));

  return [
    ...posts,
    {
      slug: "draft-story",
      title: "Draft",
      type: "POST",
      status: "DRAFT",
      publishedAt: new Date(Date.UTC(2020, 0, 2)),
    },
    {
      slug: "scheduled-story",
      title: "Scheduled",
      type: "POST",
      status: "PUBLISHED",
      publishedAt: new Date("2030-01-01T00:00:00Z"),
    },
    {
      slug: "a-page",
      title: "Page",
      type: "PAGE",
      status: "PUBLISHED",
      publishedAt: new Date(Date.UTC(2020, 0, 3)),
    },
  ];
}

function neighboursFor(rows: Row[], slug: string) {
  const current = rows.find((row) => row.slug === slug)!;
  const anchor = { slug, publishedAt: current.publishedAt! };

  const pick = (direction: "newer" | "older") =>
    firstMatch(
      rows,
      adjacentPublishedPostWhere(anchor, direction, now) as Record<
        string,
        unknown
      >,
      adjacentPublishedPostOrder(direction) as Record<string, "asc" | "desc">[],
    );

  return { newer: pick("newer"), older: pick("older") };
}

describe("adjacent published post criteria", () => {
  it("finds the true neighbours for every story, including those beyond the newest 200", () => {
    const rows = corpus(250);
    const list = publicList(rows);

    expect(list).toHaveLength(250);

    list.forEach((story, index) => {
      const expected = {
        newer: index > 0 ? list[index - 1] : null,
        older: index < list.length - 1 ? list[index + 1] : null,
      };
      const actual = neighboursFor(rows, story.slug);

      expect(actual.newer?.slug ?? null).toBe(expected.newer?.slug ?? null);
      expect(actual.older?.slug ?? null).toBe(expected.older?.slug ?? null);
    });
  });

  it("never returns drafts, scheduled posts, pages or the story itself", () => {
    const rows = corpus(10);
    const visible = new Set(publicList(rows).map((row) => row.slug));

    for (const story of visible) {
      const { newer, older } = neighboursFor(rows, story);

      for (const neighbour of [newer, older]) {
        if (neighbour) {
          expect(visible.has(neighbour.slug)).toBe(true);
          expect(neighbour.slug).not.toBe(story);
        }
      }
    }

    expect(visible.has("draft-story")).toBe(false);
    expect(visible.has("scheduled-story")).toBe(false);
    expect(visible.has("a-page")).toBe(false);
  });

  it("orders equal timestamps by slug, matching the public list", () => {
    const rows = corpus(6);
    const list = publicList(rows);
    const middle = list[2];

    expect(neighboursFor(rows, middle.slug).older?.slug).toBe(list[3].slug);
    expect(neighboursFor(rows, middle.slug).newer?.slug).toBe(list[1].slug);
  });
});

describe("getPublishedPostNeighbours", () => {
  beforeEach(() => {
    findFirst.mockReset();
  });

  it("returns null when the story is not publicly visible", async () => {
    findFirst.mockResolvedValueOnce(null);

    await expect(getPublishedPostNeighbours("missing")).resolves.toBeNull();
    expect(findFirst).toHaveBeenCalledTimes(1);
  });

  it("selects only the slug and title of each neighbour", async () => {
    findFirst
      .mockResolvedValueOnce({
        slug: "current",
        publishedAt: new Date("2025-01-02T00:00:00Z"),
      })
      .mockResolvedValueOnce({ slug: "newer", title: "Newer" })
      .mockResolvedValueOnce(null);

    await expect(getPublishedPostNeighbours("current", now)).resolves.toEqual({
      newer: { slug: "newer", title: "Newer" },
      older: null,
    });

    for (const [call] of findFirst.mock.calls.slice(1)) {
      expect(call.select).toEqual({ slug: true, title: true });
    }
  });
});
