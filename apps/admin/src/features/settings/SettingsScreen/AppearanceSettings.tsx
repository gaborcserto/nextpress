"use client";

import {
  AppearanceCatalogSchema,
  AppearanceSchema,
  restoreTemplateDefaults,
} from "@nextpress/shared";
import { useEffect, useEffectEvent, useState } from "react";
import { FiMonitor, FiMoon, FiRotateCcw, FiSun } from "react-icons/fi";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import {
  AdminButton,
  Alert,
  SegmentedControl,
  Section,
  Select,
  ToggleRow,
} from "@/ui/primitives";

import { AccentSwatches } from "./AccentSwatches";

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
  patch: Partial<Record<"accent" | "showSidebar", string | boolean>>,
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

export default function AppearanceSettings({
  onChangeAction,
}: {
  onChangeAction: (selection: AppearanceSelection, dirty: boolean) => void;
}) {
  const text = useTranslations("settings");
  // Reading the callback through an effect event keeps the load below tied to `attempt` only: a parent
  // that passes a new handler on each render must not re-fetch the saved appearance and undo a switch.
  const reportSelection = useEffectEvent(onChangeAction);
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
        reportSelection(active, false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      });

    return () => controller.abort();
  }, [attempt]);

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
        <div className="admin-appearance-settings-form">
          <div className="admin-settings-info-grid items-start">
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
            <SegmentedControl
              caption={text("colorMode")}
              label={text("colorMode")}
              value={selection.colorMode}
              options={[
                { value: "light", label: text("light"), icon: FiSun },
                { value: "dark", label: text("dark"), icon: FiMoon },
                { value: "system", label: text("system"), icon: FiMonitor },
              ]}
              onChangeAction={(colorMode) =>
                changeSelection({ ...selection, colorMode })
              }
            />
          </div>
          <AccentSwatches
            label={text("accent")}
            value={settings.accent}
            options={template.accents.map(({ id, label, light }) => ({
              id,
              label: accentLabel(id, label, text),
              color: light.accent,
            }))}
            onChangeAction={(value) => {
              if (template.accents.some(({ id }) => id === value)) {
                changeSelection(
                  withActiveSettings(selection, { accent: value }),
                );
              }
            }}
          />
          <ToggleRow
            id="appearance-sidebar"
            label={text("sidebar")}
            checked={settings.showSidebar}
            onChangeAction={(checked) =>
              changeSelection(
                withActiveSettings(selection, { showSidebar: checked }),
              )
            }
          />
          <div>
            <AdminButton
              onClick={() =>
                changeSelection(
                  restoreTemplateDefaults(selection, selection.websiteTemplate),
                )
              }
            >
              <FiRotateCcw aria-hidden="true" />
              {text("restoreTemplateDefaults")}
            </AdminButton>
          </div>
        </div>
      )}
    </Section>
  );
}
