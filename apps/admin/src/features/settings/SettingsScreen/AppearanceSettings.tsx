"use client";

import {
  AppearanceCatalogSchema,
  AppearanceSchema,
  restoreTemplateDefaults,
} from "@nextpress/shared";
import { useEffect, useState } from "react";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton, Alert, Checkbox, Section, Select } from "@/ui/primitives";

import type { z } from "zod";

const endpoint = "/api/admin/settings/appearance";

type AppearanceSelection = z.infer<typeof AppearanceSchema>;
type AppearanceCatalog = z.infer<typeof AppearanceCatalogSchema>;
type Translate = ReturnType<typeof useTranslations<"settings">>;

function readSelection(payload: unknown, catalog: AppearanceCatalog) {
  const selection = AppearanceSchema.parse(payload);

  if (!catalog.some(({ id }) => id === selection.websiteTemplate)) {
    throw new Error("Appearance is unavailable in the catalog");
  }

  return selection;
}

/** Only the active template's settings change; the other template keeps its values. */
function withActiveSettings(
  selection: AppearanceSelection,
  patch: Partial<
    Record<
      "accent" | "showCarousel" | "showSidebar" | "featuredLayout",
      string | boolean
    >
  >,
) {
  const id = selection.websiteTemplate;

  return AppearanceSchema.parse({
    ...selection,
    templateSettings: {
      ...selection.templateSettings,
      [id]: { ...selection.templateSettings[id], ...patch },
    },
  });
}

function accentLabel(id: string, fallback: string, translate: Translate) {
  switch (id) {
    case "burnt-orange":
      return translate("accent.burntOrange");
    case "teal":
      return translate("accent.teal");
    case "plum":
      return translate("accent.plum");
    case "forest":
      return translate("accent.forest");
    case "blue":
      return translate("accent.blue");
    case "crimson":
      return translate("accent.crimson");
    case "green":
      return translate("accent.green");
    case "gold":
      return translate("accent.gold");
    default:
      return fallback;
  }
}

function layoutLabel(id: string, translate: Translate) {
  switch (id) {
    case "lead":
      return translate("layout.lead");
    case "balanced":
      return translate("layout.balanced");
    case "briefs":
      return translate("layout.briefs");
    default:
      return id;
  }
}

export default function AppearanceSettings({
  onChangeAction,
}: {
  onChangeAction: (selection: AppearanceSelection, dirty: boolean) => void;
}) {
  const text = useTranslations("settings");
  const [catalog, setCatalog] = useState<AppearanceCatalog>([]);
  const [selection, setSelection] = useState<AppearanceSelection | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const options = { cache: "no-store", signal: controller.signal } as const;

    void Promise.all([
      jsonFetcher<unknown>(endpoint, options),
      jsonFetcher<unknown>(`${endpoint}/catalog`, options),
    ])
      .then(([appearance, metadata]) => {
        if (controller.signal.aborted) {
          return;
        }

        const templates = AppearanceCatalogSchema.parse(metadata);
        const active = readSelection(appearance, templates);
        setCatalog(templates);
        setSelection(active);
        onChangeAction(active, false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      });

    return () => controller.abort();
  }, [attempt, onChangeAction]);

  const template = catalog.find(({ id }) => id === selection?.websiteTemplate);
  const settings = selection?.templateSettings[selection.websiteTemplate];

  function changeSelection(next: AppearanceSelection) {
    setSelection(next);
    onChangeAction(next, true);
  }

  return (
    <Section title={text("appearance")} desc={text("appearanceDescription")}>
      {loadFailed && (
        <>
          <Alert status="error" message={text("appearanceLoadError")} />
          <AdminButton
            onClick={() => {
              setLoadFailed(false);
              setAttempt((previous) => previous + 1);
            }}
          >
            {text("retryAppearance")}
          </AdminButton>
        </>
      )}
      {!loadFailed && !selection && (
        <p role="status">{text("appearanceLoading")}</p>
      )}
      {selection && template && settings && (
        <div className="admin-appearance-settings-form max-w-3xl">
          <fieldset className="grid min-w-0 gap-4 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
            <Select
              label={text("template")}
              fullWidth
              options={catalog.map(({ id }) => ({
                value: id,
                label:
                  id === "magazine"
                    ? text("catalog.magazine")
                    : text("catalog.minimal"),
              }))}
              value={selection.websiteTemplate}
              onChangeAction={(value) => {
                const next = catalog.find(({ id }) => id === value);

                if (next) {
                  changeSelection(
                    AppearanceSchema.parse({
                      ...selection,
                      websiteTemplate: next.id,
                    }),
                  );
                }
              }}
            />
            <Select
              label={text("accent")}
              fullWidth
              options={template.accents.map(({ id, label }) => ({
                value: id,
                label: accentLabel(id, label, text),
              }))}
              value={settings.accent}
              onChangeAction={(value) => {
                if (template.accents.some(({ id }) => id === value)) {
                  changeSelection(
                    withActiveSettings(selection, { accent: value }),
                  );
                }
              }}
            />
            <Select
              label={text("colorMode")}
              fullWidth
              options={[
                { value: "light", label: text("light") },
                { value: "dark", label: text("dark") },
                { value: "system", label: text("system") },
              ]}
              value={selection.colorMode}
              onChangeAction={(value) => {
                const mode = AppearanceSchema.shape.colorMode.safeParse(value);

                if (mode.success) {
                  changeSelection({ ...selection, colorMode: mode.data });
                }
              }}
            />
          </fieldset>
          <fieldset className="mt-6 grid min-w-0 gap-3">
            <Checkbox
              label={text("featuredCarousel")}
              checked={settings.showCarousel}
              onChangeAction={(checked) =>
                changeSelection(
                  withActiveSettings(selection, { showCarousel: checked }),
                )
              }
            />
            <Checkbox
              label={text("sidebar")}
              checked={settings.showSidebar}
              onChangeAction={(checked) =>
                changeSelection(
                  withActiveSettings(selection, { showSidebar: checked }),
                )
              }
            />
            {template.featuredLayouts.length > 0 &&
              "featuredLayout" in settings && (
                <Select
                  label={text("featuredLayout")}
                  fullWidth
                  options={template.featuredLayouts.map((id) => ({
                    value: id,
                    label: layoutLabel(id, text),
                  }))}
                  value={settings.featuredLayout}
                  onChangeAction={(value) => {
                    if (template.featuredLayouts.some((id) => id === value)) {
                      changeSelection(
                        withActiveSettings(selection, {
                          featuredLayout: value,
                        }),
                      );
                    }
                  }}
                />
              )}
          </fieldset>
          <div className="mt-6">
            <AdminButton
              onClick={() =>
                changeSelection(
                  restoreTemplateDefaults(selection, selection.websiteTemplate),
                )
              }
            >
              {text("restoreTemplateDefaults")}
            </AdminButton>
          </div>
        </div>
      )}
    </Section>
  );
}
