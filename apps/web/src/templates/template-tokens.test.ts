// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Structural checks on the token files: every template publishes the same semantic roles,
 * and the neutral text roles keep WCAG AA contrast against the surfaces they sit on.
 */
const files = {
  minimal: "minimal/minimal.tokens.css",
  magazine: "magazine/magazine.tokens.css",
};

function readBlock(css: string, selector: string) {
  const start = css.indexOf(`${selector} {`);

  if (start < 0) {
    throw new Error(`Missing block: ${selector}`);
  }

  return css.slice(start, css.indexOf("}", start));
}

function token(block: string, name: string) {
  const value = block.match(new RegExp(`--${name}: (#[0-9a-fA-F]{6});`))?.[1];

  if (!value) {
    throw new Error(`Missing hex token: --${name}`);
  }

  return value;
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;

    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string) {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a,
  );

  return (lighter + 0.05) / (darker + 0.05);
}

const roles = ["color-page", "color-text", "color-text-muted"] as const;

describe.each(Object.entries(files))("%s tokens", (template, file) => {
  const css = readFileSync(new URL(file, import.meta.url), "utf8");
  const light = readBlock(css, `[data-website-template="${template}"]`);
  const dark = readBlock(
    css,
    `[data-website-template="${template}"][data-color-mode="dark"]`,
  );

  it("defines the semantic roles shared components consume in both modes", () => {
    for (const role of roles) {
      expect(light).toContain(`--${role}:`);
      expect(dark).toContain(`--${role}:`);
    }
  });

  it.each(["light", "dark"] as const)(
    "keeps text AA on the page in %s mode",
    (mode) => {
      const block = mode === "light" ? light : dark;
      const page = token(block, "color-page");

      expect(contrast(token(block, "color-text"), page)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(
        contrast(token(block, "color-text-muted"), page),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("keeps the inverse footer roles legible", () => {
    const inverse = readBlock(css, `[data-website-template="${template}"]`);
    const surface = inverse.includes("--color-surface-inverse")
      ? token(light, "color-surface-inverse")
      : token(light, "color-page");

    expect(
      contrast(token(light, "color-text-inverse"), surface),
    ).toBeGreaterThanOrEqual(4.5);
  });

  // Rules are not text, so they need the 3:1 non-text contrast against the page they divide.
});
