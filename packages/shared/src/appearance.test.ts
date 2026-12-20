import { describe, expect, it } from "vitest";

import { PublicSiteSettingsSchema } from "./api-contracts";
import {
  APPEARANCE_CATALOG,
  AppearanceCatalogSchema,
  AppearanceSchema,
  DEFAULT_APPEARANCE,
  normalizeAppearance,
  restoreTemplateDefaults,
  TEMPLATE_DEFAULT_SETTINGS,
  TEMPLATE_SURFACES,
} from "./appearance";

const oldResponse = {
  siteName: "Publication",
  siteDescription: "Description",
  postListingMode: "PAGINATION",
  postsPerPage: 10,
};
const newResponse = { ...oldResponse, appearance: DEFAULT_APPEARANCE };

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(hex.slice(index, index + 2), 16) / 255;

    return channel <= 0.03928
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

describe("appearance contract", () => {
  it.each(["light", "dark", "system"])(
    "accepts implemented combinations in %s",
    (colorMode) => {
      expect(
        AppearanceSchema.parse({ ...DEFAULT_APPEARANCE, colorMode }).colorMode,
      ).toBe(colorMode);
    },
  );

  it("advertises the two supported templates with their accents", () => {
    expect(
      APPEARANCE_CATALOG.map((entry) => [
        entry.id,
        entry.accents.map((accent) => accent.id),
      ]),
    ).toEqual([
      ["minimal", ["burnt-orange", "teal", "plum", "forest"]],
      ["magazine", ["blue", "crimson", "green", "gold"]],
    ]);
  });

  it("validates the catalog response served to Admin", () => {
    expect(AppearanceCatalogSchema.parse(APPEARANCE_CATALOG)).toEqual(
      APPEARANCE_CATALOG,
    );
  });

  it.each(
    APPEARANCE_CATALOG.flatMap((template) =>
      template.accents.flatMap((accent) => [
        {
          label: `${template.id} ${accent.id} light`,
          text: accent.light.text,
          surface: TEMPLATE_SURFACES[template.id].light,
        },
        {
          label: `${template.id} ${accent.id} dark`,
          text: accent.dark.text,
          surface: TEMPLATE_SURFACES[template.id].dark,
        },
      ]),
    ),
  )("keeps $label text AA against its surface", ({ text, surface }) => {
    expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    {},
    null,
    { ...DEFAULT_APPEARANCE, websiteTemplate: "blog" },
    { ...DEFAULT_APPEARANCE, websiteTemplate: "corporate" },
    { ...DEFAULT_APPEARANCE, colorMode: "sepia" },
    { ...DEFAULT_APPEARANCE, siteName: "injected" },
    {
      ...DEFAULT_APPEARANCE,
      templateSettings: {
        ...DEFAULT_APPEARANCE.templateSettings,
        minimal: { ...TEMPLATE_DEFAULT_SETTINGS.minimal, accent: "red" },
      },
    },
    {
      ...DEFAULT_APPEARANCE,
      templateSettings: {
        ...DEFAULT_APPEARANCE.templateSettings,
        magazine: {
          ...TEMPLATE_DEFAULT_SETTINGS.magazine,
          featuredLayout: "carousel",
        },
      },
    },
  ])("rejects invalid administrative writes %j", (value) => {
    expect(AppearanceSchema.safeParse(value).success).toBe(false);
  });

  it.each([
    undefined,
    null,
    {},
    { websiteTemplate: "obsolete", colorMode: "obsolete" },
  ])("normalizes missing and obsolete data %j", (value) => {
    expect(normalizeAppearance(value)).toEqual(DEFAULT_APPEARANCE);
  });

  it("maps legacy blog configuration to Minimal without discarding colour mode", () => {
    expect(
      normalizeAppearance({
        websiteTemplate: "blog",
        stylePreset: "modern",
        colorMode: "dark",
      }),
    ).toEqual({ ...DEFAULT_APPEARANCE, colorMode: "dark" });
  });

  it("keeps each template's settings independent when the active template changes", () => {
    const customised = normalizeAppearance({
      websiteTemplate: "magazine",
      templateSettings: {
        minimal: { accent: "teal", showCarousel: true, showSidebar: false },
        magazine: {
          accent: "gold",
          showCarousel: false,
          showSidebar: true,
          featuredLayout: "briefs",
        },
      },
    });
    const switched = normalizeAppearance({
      ...customised,
      websiteTemplate: "minimal",
    });

    expect(switched.templateSettings.minimal).toEqual({
      accent: "teal",
      showCarousel: true,
      showSidebar: false,
    });
    expect(switched.templateSettings.magazine).toEqual(
      customised.templateSettings.magazine,
    );
  });

  it("falls back field by field rather than resetting the whole template", () => {
    expect(
      normalizeAppearance({
        templateSettings: {
          minimal: {
            accent: "unknown",
            showCarousel: true,
            showSidebar: "yes",
          },
        },
      }).templateSettings.minimal,
    ).toEqual({
      accent: "burnt-orange",
      showCarousel: true,
      showSidebar: true,
    });
  });

  it("restores defaults for one template only", () => {
    const changed = normalizeAppearance({
      websiteTemplate: "magazine",
      templateSettings: {
        minimal: { accent: "teal", showCarousel: true, showSidebar: false },
        magazine: {
          accent: "gold",
          showCarousel: false,
          showSidebar: false,
          featuredLayout: "briefs",
        },
      },
    });
    const restored = restoreTemplateDefaults(changed, "magazine");

    expect(restored.templateSettings.magazine).toEqual(
      TEMPLATE_DEFAULT_SETTINGS.magazine,
    );
    expect(restored.templateSettings.minimal).toEqual(
      changed.templateSettings.minimal,
    );
  });

  it.each([oldResponse, newResponse])(
    "accepts old and expanded public response fixtures",
    (value) => {
      expect(PublicSiteSettingsSchema.parse(value)).toEqual(value);
    },
  );

  it.each([
    null,
    "classic",
    {},
    { ...DEFAULT_APPEARANCE, colorMode: 1 },
    { ...DEFAULT_APPEARANCE, clientSecret: "secret" },
  ])(
    "does not normalize malformed wire objects %j into success",
    (appearance) => {
      expect(
        PublicSiteSettingsSchema.safeParse({ ...oldResponse, appearance })
          .success,
      ).toBe(false);
    },
  );
});
