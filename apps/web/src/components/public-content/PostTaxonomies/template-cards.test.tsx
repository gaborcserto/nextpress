import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { MagazinePostCards } from "@/templates/magazine/MagazineStory";
import { MinimalPostCards } from "@/templates/minimal/MinimalStory";

const category = { type: "CATEGORY" as const, slug: "design", name: "Design" };
const tag = {
  type: "TAG" as const,
  slug: "accessibility",
  name: "Accessibility",
};

it.each([MinimalPostCards, MagazinePostCards])(
  "includes categories and tags in each list variant",
  (List) => {
    render(
      <List
        posts={[
          {
            slug: "story",
            title: "Story",
            summary: "",
            publishedAt: "2025-01-01T00:00:00Z",
            author: null,
            cover: null,
            taxonomies: [category, tag],
          },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: category.name })).toHaveAttribute(
      "href",
      "/en/categories/design",
    );
    expect(screen.getByRole("link", { name: tag.name })).toHaveAttribute(
      "href",
      "/en/tags/accessibility",
    );
  },
);

it("places taxonomy after the date in Minimal story entries", () => {
  render(
    <MinimalPostCards
      posts={[
        {
          slug: "story",
          title: "Story",
          summary: "A short excerpt.",
          publishedAt: "2025-01-01T00:00:00Z",
          author: null,
          cover: null,
          taxonomies: [category, tag],
        },
      ]}
    />,
  );
  const title = screen.getByRole("heading", { name: "Story" });
  const date = screen.getByText("January 1, 2025, 00:00");
  const summary = screen.getByText("A short excerpt.");
  const categoryLink = screen.getByRole("link", { name: category.name });
  const tagLink = screen.getByRole("link", { name: tag.name });

  expect(
    title.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    summary.compareDocumentPosition(date) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    date.compareDocumentPosition(categoryLink) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    categoryLink.compareDocumentPosition(tagLink) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
