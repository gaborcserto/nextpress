// @vitest-environment node
import {
  DEFAULT_APPEARANCE,
  TEMPLATE_DEFAULT_SETTINGS,
} from "@nextpress/shared";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { accentStyle, resolveWebsiteAppearance } from "./website-appearance";

describe("resolveWebsiteAppearance", () => {
  it.each([undefined, {}, { websiteTemplate: "blog", colorMode: "invalid" }])(
    "resolves the Minimal default for %j",
    (input) => {
      expect(resolveWebsiteAppearance(input)).toMatchObject({
        websiteTemplate: "minimal",
        colorMode: "light",
        settings: TEMPLATE_DEFAULT_SETTINGS.minimal,
      });
    },
  );

  it("selects the active template's settings and accent", () => {
    const resolved = resolveWebsiteAppearance({
      ...DEFAULT_APPEARANCE,
      websiteTemplate: "magazine",
      templateSettings: {
        ...DEFAULT_APPEARANCE.templateSettings,
        magazine: {
          accent: "crimson",
          showSidebar: true,
        },
      },
    });

    expect(resolved.websiteTemplate).toBe("magazine");
    // Carousel and featured layout are Home page settings; Appearance resolves the sidebar and accent.
    expect(resolved.settings).toMatchObject({ showSidebar: true });
    expect(resolved.accent).toMatchObject({
      "--np-accent-light": "#9c2f3a",
    });
  });

  it("preserves the saved colour mode", () => {
    expect(
      resolveWebsiteAppearance({
        websiteTemplate: "minimal",
        colorMode: "system",
      }),
    ).toMatchObject({ websiteTemplate: "minimal", colorMode: "system" });
  });
});

describe("accentStyle", () => {
  it("publishes light and dark pairs from the shared catalog", () => {
    expect(accentStyle("minimal", "teal")).toEqual({
      "--np-accent-light": "#2b7a78",
      "--np-accent-light-text": "#1f5f5c",
      "--np-accent-dark": "#6fc2bf",
      "--np-accent-dark-text": "#6fc2bf",
    });
  });

  it("publishes nothing for an accent outside the template's palette", () => {
    expect(accentStyle("minimal", "blue")).toEqual({});
  });
});
