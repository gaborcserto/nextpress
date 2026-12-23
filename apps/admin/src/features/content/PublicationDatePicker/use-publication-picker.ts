import {
  usePickerCalendar,
  usePickerSelection,
} from "./publication-picker-calendar";
import {
  openPickerPopover,
  usePickerPopover,
} from "./publication-picker-popover";
import { usePickerText } from "./publication-picker-text";

import type { PickerInput, PickerText } from "./publication-picker-text";

type PickerIdentity = PickerInput & {
  id: string;
  dialogId: string;
  disabled: boolean;
  text: PickerText;
};

/** The identity, locale and stored-value fields the picker renders from. */
function pickerDetails({
  id,
  dialogId,
  disabled,
  text,
  locale,
  timeZone,
  dateFormat,
  timeFormat,
  parts,
  todayParts,
  onChange,
  onValidityChange,
}: PickerIdentity) {
  return {
    id,
    dialogId,
    text,
    disabled,
    locale,
    timeZone,
    dateFormat,
    timeFormat,
    parts,
    todayParts,
    today: todayParts?.dateKey,
    onChange,
    onValidityChange,
  };
}

/** Everything the picker's field and dialog read or change, assembled once per render. */
export function usePickerViewModel(input: PickerIdentity) {
  const { locale, dateFormat, timeFormat, parts, todayParts } = input;
  const field = usePickerText(input);
  const popover = usePickerPopover();
  const calendar = usePickerCalendar({ parts, todayParts, locale });
  const selection = usePickerSelection({
    parts,
    todayParts,
    locale,
    dateFormat,
    timeFormat,
    dateText: field.dateText,
    timeText: field.timeText,
    commit: field.commit,
    setCursor: calendar.setCursor,
  });

  return {
    ...field,
    ...popover,
    ...calendar,
    ...selection,
    ...pickerDetails(input),
    openPopover: () =>
      openPickerPopover({
        popover,
        calendar,
        setDraftTime: selection.setDraftTime,
        parts,
        todayParts,
        timeText: field.timeText,
        locale,
        timeFormat,
      }),
  };
}

/** Everything the picker's field and dialog read or change, assembled once per render. */
export type PickerViewModel = ReturnType<typeof usePickerViewModel>;
