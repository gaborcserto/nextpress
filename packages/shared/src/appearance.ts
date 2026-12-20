import { z } from "zod";

/**
 * Curated palettes: every accent is an explicit light and dark pair. `accent` fills
 * markers and fills; `text` is the text-safe step for links and labels (WCAG AA 4.5:1
 * against the template surface, enforced by appearance.test.ts).
 */
const ACCENT_PALETTES = {
  minimal: [
    {
      id: "burnt-orange",
      label: "Burnt orange",
      light: { accent: "#c47740", text: "#85512c" },
      dark: { accent: "#e89550", text: "#e89550" },
    },
    {
      id: "teal",
      label: "Teal",
      light: { accent: "#2b7a78", text: "#1f5f5c" },
      dark: { accent: "#6fc2bf", text: "#6fc2bf" },
    },
    {
      id: "plum",
      label: "Plum",
      light: { accent: "#8a4b7a", text: "#8a4b7a" },
      dark: { accent: "#d79ccb", text: "#d79ccb" },
    },
    {
      id: "forest",
      label: "Forest",
      light: { accent: "#4f7a3a", text: "#3d6230" },
      dark: { accent: "#9cc98a", text: "#9cc98a" },
    },
  ],
  magazine: [
    {
      id: "blue",
      label: "Blue",
      light: { accent: "#285e80", text: "#285e80" },
      dark: { accent: "#8abad6", text: "#8abad6" },
    },
    {
      id: "crimson",
      label: "Crimson",
      light: { accent: "#9c2f3a", text: "#9c2f3a" },
      dark: { accent: "#f09aa4", text: "#f09aa4" },
    },
    {
      id: "green",
      label: "Green",
      light: { accent: "#2f6b3a", text: "#2f6b3a" },
      dark: { accent: "#97d1a1", text: "#97d1a1" },
    },
    {
      id: "gold",
      label: "Gold",
      light: { accent: "#8a6417", text: "#8a6417" },
      dark: { accent: "#e8c46a", text: "#e8c46a" },
    },
  ],
} as const;

/** Neutral surfaces each template paints; used by contrast tests and documentation. */
export const TEMPLATE_SURFACES = {
  minimal: { light: "#eeede9", dark: "#141517" },
  magazine: { light: "#fafafa", dark: "#181818" },
} as const;

export const FEATURED_LAYOUTS = ["lead", "balanced", "briefs"] as const;

const minimalAccentIds = ACCENT_PALETTES.minimal.map(({ id }) => id);
const magazineAccentIds = ACCENT_PALETTES.magazine.map(({ id }) => id);

const MinimalSettingsSchema = z.strictObject({
  accent: z.enum(minimalAccentIds as [string, ...string[]]),
  showCarousel: z.boolean(),
  showSidebar: z.boolean(),
});
const MagazineSettingsSchema = z.strictObject({
  accent: z.enum(magazineAccentIds as [string, ...string[]]),
  showCarousel: z.boolean(),
  showSidebar: z.boolean(),
  featuredLayout: z.enum(FEATURED_LAYOUTS),
});

export const TEMPLATE_DEFAULT_SETTINGS = {
  minimal: { accent: "burnt-orange", showCarousel: false, showSidebar: true },
  magazine: {
    accent: "blue",
    showCarousel: true,
    showSidebar: true,
    featuredLayout: "lead",
  },
} as const;

export type MinimalSettings = z.infer<typeof MinimalSettingsSchema>;
export type MagazineSettings = z.infer<typeof MagazineSettingsSchema>;
export type FeaturedLayout = (typeof FEATURED_LAYOUTS)[number];

/** Settings are kept per template, so switching templates never discards the other one. */
export const TemplateSettingsSchema = z.strictObject({
  minimal: MinimalSettingsSchema,
  magazine: MagazineSettingsSchema,
});

export const WEBSITE_TEMPLATE_IDS = ["minimal", "magazine"] as const;

export const AppearanceSchema = z.strictObject({
  websiteTemplate: z.enum(WEBSITE_TEMPLATE_IDS),
  colorMode: z.enum(["light", "dark", "system"]),
  templateSettings: TemplateSettingsSchema,
});
export type Appearance = z.infer<typeof AppearanceSchema>;
export type WebsiteTemplateId = Appearance["websiteTemplate"];
export type TemplateSettingsMap = Appearance["templateSettings"];

export const DEFAULT_APPEARANCE: Appearance = {
  websiteTemplate: "minimal",
  colorMode: "light",
  templateSettings: {
    minimal: { ...TEMPLATE_DEFAULT_SETTINGS.minimal },
    magazine: { ...TEMPLATE_DEFAULT_SETTINGS.magazine },
  },
};

export type AccentPalette = {
  readonly id: string;
  readonly label: string;
  readonly light: { readonly accent: string; readonly text: string };
  readonly dark: { readonly accent: string; readonly text: string };
};

/** Selectable options only: each entry has a compiled public implementation. */
export const APPEARANCE_CATALOG = [
  {
    id: "minimal",
    label: "Minimal",
    defaultAccent: TEMPLATE_DEFAULT_SETTINGS.minimal.accent,
    accents: ACCENT_PALETTES.minimal,
    featuredLayouts: [] as readonly FeaturedLayout[],
  },
  {
    id: "magazine",
    label: "Magazine",
    defaultAccent: TEMPLATE_DEFAULT_SETTINGS.magazine.accent,
    accents: ACCENT_PALETTES.magazine,
    featuredLayouts: FEATURED_LAYOUTS,
  },
] as const;

const AccentPaletteSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string().min(1),
  light: z.strictObject({ accent: z.string(), text: z.string() }),
  dark: z.strictObject({ accent: z.string(), text: z.string() }),
});
const CatalogEntrySchema = z.strictObject({
  id: z.enum(WEBSITE_TEMPLATE_IDS),
  label: z.string().min(1),
  defaultAccent: z.string().min(1),
  accents: z.array(AccentPaletteSchema).min(1),
  featuredLayouts: z.array(z.enum(FEATURED_LAYOUTS)),
});
export const AppearanceCatalogSchema = z
  .array(CatalogEntrySchema)
  .length(WEBSITE_TEMPLATE_IDS.length)
  .refine((templates) =>
    templates.every(
      ({ defaultAccent, accents }) =>
        new Set(accents.map(({ id }) => id)).size === accents.length &&
        accents.some(({ id }) => id === defaultAccent),
    ),
  );

/**
 * Public wire shape. Strict about fields, but identifiers and settings stay loose: a previous
 * release may still have stored retired values, and readers normalise them with
 * normalizeAppearance rather than failing the whole settings response.
 */
export const PublicAppearanceSchema = z.strictObject({
  websiteTemplate: z.string(),
  colorMode: z.string(),
  templateSettings: z.unknown().optional(),
});

function pick<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.find((entry) => entry === value) ?? fallback;
}

function readTemplateSettings(
  value: unknown,
): Record<"minimal" | "magazine", Record<string, unknown>> {
  const source =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const minimal = source.minimal;
  const magazine = source.magazine;

  return {
    minimal:
      minimal && typeof minimal === "object"
        ? (minimal as Record<string, unknown>)
        : {},
    magazine:
      magazine && typeof magazine === "object"
        ? (magazine as Record<string, unknown>)
        : {},
  };
}

/**
 * Tolerant reader for stored and legacy data: unknown or malformed fields fall back to
 * defaults field by field, so one bad value never resets the whole configuration.
 */
export function normalizeAppearance(value: unknown): Appearance {
  const input =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};

  const stored = readTemplateSettings(input.templateSettings);
  const minimalDefaults = TEMPLATE_DEFAULT_SETTINGS.minimal;
  const magazineDefaults = TEMPLATE_DEFAULT_SETTINGS.magazine;
  const minimalAccent = ACCENT_PALETTES.minimal.map(({ id }) => id);
  const magazineAccent = ACCENT_PALETTES.magazine.map(({ id }) => id);

  return {
    websiteTemplate: pick(
      input.websiteTemplate,
      WEBSITE_TEMPLATE_IDS,
      DEFAULT_APPEARANCE.websiteTemplate,
    ),
    colorMode: pick(
      input.colorMode,
      ["light", "dark", "system"] as const,
      DEFAULT_APPEARANCE.colorMode,
    ),
    templateSettings: {
      minimal: {
        accent: pick(
          stored.minimal.accent,
          minimalAccent,
          minimalDefaults.accent,
        ),
        showCarousel: readBoolean(
          stored.minimal.showCarousel,
          minimalDefaults.showCarousel,
        ),
        showSidebar: readBoolean(
          stored.minimal.showSidebar,
          minimalDefaults.showSidebar,
        ),
      },
      magazine: {
        accent: pick(
          stored.magazine.accent,
          magazineAccent,
          magazineDefaults.accent,
        ),
        showCarousel: readBoolean(
          stored.magazine.showCarousel,
          magazineDefaults.showCarousel,
        ),
        showSidebar: readBoolean(
          stored.magazine.showSidebar,
          magazineDefaults.showSidebar,
        ),
        featuredLayout: pick(
          stored.magazine.featuredLayout,
          FEATURED_LAYOUTS,
          magazineDefaults.featuredLayout,
        ),
      },
    },
  };
}

function readBoolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

/** Restore defaults for one template, leaving the other template's settings untouched. */
export function restoreTemplateDefaults(
  appearance: Appearance,
  template: WebsiteTemplateId,
): Appearance {
  return {
    ...appearance,
    templateSettings: {
      ...appearance.templateSettings,
      [template]: { ...TEMPLATE_DEFAULT_SETTINGS[template] },
    },
  };
}
