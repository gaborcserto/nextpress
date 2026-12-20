import { NextPressWordmark } from "@nextpress/shared/brand";
import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));

const src = (...parts: string[]) =>
  readFileSync(join(here, "..", "..", "..", ...parts), "utf8");

describe("NextPressWordmark", () => {
  it("renders the product name with a decorative orange dot", () => {
    const { container } = render(<NextPressWordmark tone="page" />);
    const dot = container.querySelector("[aria-hidden='true']");

    expect(container.textContent).toBe("nextpress.");
    expect(dot).toHaveTextContent(".");
  });

  it("keeps the brand colours fixed in its own stylesheet, away from template accents", () => {
    const css = readFileSync(
      join(here, "../../../../../../packages/shared/src/brand/brand.css"),
      "utf8",
    );

    expect(css).toContain("--nextpress-brand-orange: #e87524");
    expect(css).toContain("light-dark(#000000, #ffffff)");
    expect(css).toContain("--nextpress-wordmark-ink: #ffffff");
    expect(css).not.toMatch(/var\(--.*accent/);
  });

  it("leaves no accent-driven wordmark colour in the Minimal and Magazine footers", () => {
    for (const file of [
      ["templates", "minimal", "MinimalShell.module.css"],
      ["templates", "magazine", "MagazineShell.module.css"],
    ]) {
      const css = src(...file);
      const product = css.slice(css.indexOf(".product {"));
      const rule = product.slice(0, product.indexOf("}") + 1);

      expect(rule).not.toMatch(/color|accent/);
      expect(css).not.toMatch(/\.product span/);
    }
  });
});
