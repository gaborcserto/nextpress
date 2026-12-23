import { useContext, useId } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import {
  AdminDateTimeContext,
  useAdminDateLocale,
} from "@/lib/settings/admin-date-time";

import { toLocalParts } from "./publication-date-format";
import { PublicationCalendarDialog } from "./PublicationCalendarDialog";
import { PublicationDateField } from "./PublicationDateField";
import styles from "./PublicationDatePicker.module.css";
import { usePickerViewModel } from "./use-publication-picker";

import type { SiteDateTime } from "@nextpress/shared/site-date-time";

type PickerFieldsProps = {
  id: string;
  value: string | null;
  locale: string;
  timeZone: string;
  dateFormat: SiteDateTime["dateFormat"];
  timeFormat: SiteDateTime["timeFormat"];
  disabled?: boolean;
  onChange: (value: string | null) => void;
  onValidityChange?: (valid: boolean) => void;
};

function PublicationDatePickerFields({
  id,
  value,
  locale,
  timeZone,
  dateFormat,
  timeFormat,
  disabled,
  onChange,
  onValidityChange,
}: PickerFieldsProps) {
  const dialogId = useId();
  const text = useTranslations("publicationDate");
  const picker = usePickerViewModel({
    id,
    dialogId,
    disabled: disabled ?? false,
    value,
    parts: toLocalParts(value, timeZone),
    todayParts: toLocalParts(new Date().toISOString(), timeZone),
    locale,
    timeZone,
    dateFormat,
    timeFormat,
    onChange,
    onValidityChange,
    text,
  });

  return (
    <div className={styles.picker}>
      <PublicationDateField picker={picker} />
      <PublicationCalendarDialog picker={picker} />
    </div>
  );
}

export default function PublicationDatePicker(props: {
  id: string;
  value: string | null;
  disabled?: boolean;
  onChange: (value: string | null) => void;
  onValidityChange?: (valid: boolean) => void;
}) {
  const locale = useAdminDateLocale();
  const text = useTranslations("publicationDate");
  const settings = useContext(AdminDateTimeContext);

  if (!settings) {
    return <p role="alert">{text("unavailable")}</p>;
  }

  return (
    <PublicationDatePickerFields
      {...props}
      key={JSON.stringify([settings.timeZone, locale])}
      locale={locale}
      timeZone={settings.timeZone}
      dateFormat={settings.dateFormat}
      timeFormat={settings.timeFormat}
    />
  );
}
