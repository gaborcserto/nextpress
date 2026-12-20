import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PublicNotFoundContent } from "./PublicNotFoundContent";

describe("Base not-found content", () => {
  it("renders standalone without a template shell and with one arrowed home link", () => {
    render(<PublicNotFoundContent />);

    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "404" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Page not found")).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Recovery" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/en/",
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(
      screen
        .getByRole("link", { name: "Back to home" })
        .querySelector('svg[aria-hidden="true"]'),
    ).toBeInTheDocument();
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });
});
