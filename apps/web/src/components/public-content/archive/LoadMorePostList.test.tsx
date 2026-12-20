import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { getNextPostBatch } = vi.hoisted(() => ({
  getNextPostBatch: vi.fn(),
}));

vi.mock("@/app/posts/actions", () => ({ getNextPostBatch }));

import { LoadMorePostList } from "./LoadMorePostList";

const post = (slug: string) => ({
  slug,
  title: `Story ${slug}`,
  summary: "",
  publishedAt: "2025-01-01T00:00:00Z",
  author: null,
  cover: null,
  taxonomies: [],
});

beforeEach(() => {
  getNextPostBatch.mockReset();
});

it.each(["minimal", "magazine"] as const)(
  "renders the %s template's card list for the first batch",
  (template) => {
    render(
      <LoadMorePostList
        template={template}
        posts={[post("one")]}
        page={1}
        hasMore={false}
        postsPerPage={1}
      />,
    );

    expect(document.querySelector("[data-post-list]")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Story one" })).toHaveAttribute(
      "href",
      "/en/posts/one",
    );
  },
);

it("appends a batch and reports how many stories were loaded", async () => {
  getNextPostBatch.mockResolvedValue({ posts: [post("two")], hasMore: false });
  render(
    <LoadMorePostList
      template="minimal"
      posts={[post("one")]}
      page={1}
      hasMore
      postsPerPage={1}
    />,
  );

  fireEvent.click(
    await screen.findByRole("button", { name: "Load more posts" }),
  );

  expect(await screen.findByText("Story two")).toBeInTheDocument();
  expect(screen.getByText("Story one")).toBeInTheDocument();
});
