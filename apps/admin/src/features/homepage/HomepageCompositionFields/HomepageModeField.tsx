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
    <div className="form-control grid min-w-0 justify-items-start">
      <span className="label mb-1 leading-normal">
        <span className="label-text">{translate("homepage.mode.label")}</span>
      </span>
      <SegmentedControl
        label={translate("homepage.mode.label")}
        value={value}
        options={options}
        onChangeAction={onChangeAction}
      />
    </div>
  );
}
