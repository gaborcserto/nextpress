import { useTranslations } from "@/lib/i18n/use-translations";
import { SegmentedControl } from "@/ui/primitives";

export type HomepageMode = "automatic" | "manual";

/** Automatic selection or manual picking for a section, shared by the carousel and featured stories. */
export function HomepageModeField({
  value,
  onChangeAction,
}: {
  value: HomepageMode;
  onChangeAction: (mode: HomepageMode) => void;
}) {
  const translate = useTranslations();
  const options = [
    {
      value: "automatic" as const,
      label: translate("homepage.mode.automatic"),
    },
    { value: "manual" as const, label: translate("homepage.mode.manual") },
  ];

  return (
    <SegmentedControl
      caption={translate("homepage.mode.label")}
      label={translate("homepage.mode.label")}
      value={value}
      options={options}
      onChangeAction={onChangeAction}
    />
  );
}
