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

it("keeps category and tag links in Magazine list variants", () => {
  render(
    <MagazinePostCards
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
});

it("shows the category as a marker and omits tags on Minimal cards, as the reference does", () => {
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
          readingMinutes: 4,
          taxonomies: [category, tag],
        },
      ]}
    />,
  );

  expect(screen.getByText(category.name).tagName).toBe("P");
  expect(
    screen.queryByRole("link", { name: category.name }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: tag.name }),
  ).not.toBeInTheDocument();
});

it("orders the Minimal card as marker, headline, summary, then date and reading time", () => {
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
          readingMinutes: 4,
          taxonomies: [category],
        },
      ]}
    />,
  );

  const marker = screen.getByText(category.name);
  const title = screen.getByRole("heading", { name: "Story" });
  const summary = screen.getByText("A short excerpt.");
  const date = screen.getByText("January 1, 2025, 00:00");

  expect(
    marker.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    title.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(
    summary.compareDocumentPosition(date) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(date.parentElement).toHaveTextContent("4 min read");
});
