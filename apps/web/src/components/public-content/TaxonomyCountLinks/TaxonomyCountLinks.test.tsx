import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { TaxonomyCountLinks } from "./TaxonomyCountLinks";

it("pluralizes each count with the story form that matches it", () => {
  render(
    <TaxonomyCountLinks
      items={[
        { type: "TAG", slug: "zero", name: "Zero", postCount: 0 },
        { type: "TAG", slug: "one", name: "One", postCount: 1 },
        { type: "TAG", slug: "two", name: "Two", postCount: 2 },
      ]}
    />,
  );

  expect(
    screen.getByRole("link", { name: "Zero 0 stories" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "One 1 story" })).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Two 2 stories" }),
  ).toBeInTheDocument();
});

it("lists tag names without counts when counts are switched off", () => {
  const { container } = render(
    <TaxonomyCountLinks
      showCounts={false}
      items={[
        {
          type: "TAG",
          slug: "architecture",
          name: "Architecture",
          postCount: 2,
        },
      ]}
    />,
  );

  const link = screen.getByRole("link", { name: "Architecture" });
  expect(link).toHaveAttribute(
    "href",
    expect.stringContaining("/tags/architecture"),
  );
  expect(container.textContent).toBe("Architecture");
});
