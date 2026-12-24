import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WebsiteTemplateProvider } from "@/lib/website-template-context";

import { PublicNotFoundContent } from "./PublicNotFoundContent";

describe("Not-found content", () => {
  it("renders the Minimal 404 standalone with search, a front-page link and the archive link", () => {
    render(<PublicNotFoundContent />);

    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "This page wandered off.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("search")).toHaveAttribute("action", "/search");
    expect(
      screen.getByRole("link", { name: "Back to the front page" }),
    ).toHaveAttribute("href", "/en/");
    expect(
      screen.getByRole("link", { name: "Browse the archive →" }),
    ).toHaveAttribute("href", "/en/posts");
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });

  it("renders the Magazine 404 with the big code, search and both action buttons", () => {
    render(
      <WebsiteTemplateProvider template="magazine">
        <PublicNotFoundContent />
      </WebsiteTemplateProvider>,
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "This page doesn’t exist",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("search")).toHaveAttribute("action", "/search");
    expect(
      screen.getByRole("searchbox", { name: "Search stories" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Front page" })).toHaveAttribute(
      "href",
      "/en/",
    );
    expect(screen.getByRole("link", { name: "All stories" })).toHaveAttribute(
      "href",
      "/en/posts",
    );
  });

  it("hides the decorative Magazine status code from assistive technology", () => {
    const { container } = render(
      <WebsiteTemplateProvider template="magazine">
        <PublicNotFoundContent />
      </WebsiteTemplateProvider>,
    );

    expect(container.querySelector("p[aria-hidden='true']")).toHaveTextContent(
      "404",
    );
  });
});
