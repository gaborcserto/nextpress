import { AppearanceSchema, restoreTemplateDefaults } from "@nextpress/shared";
import { FiMonitor, FiMoon, FiRotateCcw, FiSun } from "react-icons/fi";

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
import {
  useAppearanceSettings,
  type AppearanceCatalog,
  type AppearanceSelection,
} from "./use-appearance-settings";

type Translate = ReturnType<typeof useTranslations<"settings">>;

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
  const { catalog, selection, loadFailed, changeSelection, retry } =
    useAppearanceSettings(onChangeAction);

  return (
    <Section title={text("appearance")} desc={text("appearanceDescription")}>
      {loadFailed && (
        <>
          <Alert status="error" message={text("appearanceLoadError")} />
          <AdminButton onClick={retry}>{text("retryAppearance")}</AdminButton>
        </>
      )}
      {!loadFailed && !selection && (
        <p role="status">{text("appearanceLoading")}</p>
      )}
      {selection && (
        <AppearanceForm
          catalog={catalog}
          selection={selection}
          onSelectionAction={changeSelection}
        />
      )}
    </Section>
  );
}

function AppearanceForm({
  catalog,
  selection,
  onSelectionAction,
}: {
  catalog: AppearanceCatalog;
  selection: AppearanceSelection;
  onSelectionAction: (next: AppearanceSelection) => void;
}) {
  const text = useTranslations("settings");
  const template = catalog.find(({ id }) => id === selection.websiteTemplate);
  const settings = selection.templateSettings[selection.websiteTemplate];

  if (!template || !settings) {
    return null;
  }

  return (
    <div className="admin-appearance-settings-form">
      <TemplateFields
        catalog={catalog}
        selection={selection}
        onSelectionAction={onSelectionAction}
      />
      <TemplateSettingFields
        template={template}
        settings={settings}
        selection={selection}
        onSelectionAction={onSelectionAction}
      />
      <div>
        <AdminButton
          onClick={() =>
            onSelectionAction(
              restoreTemplateDefaults(selection, selection.websiteTemplate),
            )
          }
        >
          <FiRotateCcw aria-hidden="true" />
          {text("restoreTemplateDefaults")}
        </AdminButton>
      </div>
    </div>
  );
}

function TemplateFields({
  catalog,
  selection,
  onSelectionAction,
}: {
  catalog: AppearanceCatalog;
  selection: AppearanceSelection;
  onSelectionAction: (next: AppearanceSelection) => void;
}) {
  const text = useTranslations("settings");

  return (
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
            onSelectionAction(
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
          onSelectionAction({ ...selection, colorMode })
        }
      />
    </div>
  );
}

function TemplateSettingFields({
  template,
  settings,
  selection,
  onSelectionAction,
}: {
  template: AppearanceCatalog[number];
  settings: { accent: string; showSidebar: boolean };
  selection: AppearanceSelection;
  onSelectionAction: (next: AppearanceSelection) => void;
}) {
  const text = useTranslations("settings");

  return (
    <>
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
            onSelectionAction(withActiveSettings(selection, { accent: value }));
          }
        }}
      />
      <ToggleRow
        id="appearance-sidebar"
        label={text("sidebar")}
        checked={settings.showSidebar}
        onChangeAction={(checked) =>
          onSelectionAction(
            withActiveSettings(selection, { showSidebar: checked }),
          )
        }
      />
    </>
  );
}
