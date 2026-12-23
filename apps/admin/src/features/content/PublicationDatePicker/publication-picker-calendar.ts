import { useEffect, useRef, useState } from "react";

import {
  clockValue,
  formatDate,
  formatTime,
  localDate,
  parseClock,
  parseDate,
  parseTime,
} from "./publication-date-format";

import type { SiteDateTime } from "@nextpress/shared/site-date-time";

import type { CalendarView, ClockTime } from "./publication-date-format";
import type { LocalParts } from "./publication-picker-shared";

/** The 42 cells of the month grid, starting on the Monday of the first week. */
function calendarDays(cursor: Date) {
  const first = localDate(cursor.getUTCFullYear(), cursor.getUTCMonth(), 1);
  const offset = (first.getUTCDay() + 6) % 7;

  return Array.from({ length: 42 }, (_, index) =>
    localDate(
      cursor.getUTCFullYear(),
      cursor.getUTCMonth(),
      index - offset + 1,
    ),
  );
}

function monthOptionsFor(locale: string) {
  return Array.from({ length: 12 }, (_, month) => ({
    label: new Intl.DateTimeFormat(locale, {
      month: "short",
      timeZone: "UTC",
    }).format(localDate(2024, month, 1)),
    value: month,
  }));
}

/** Returns focus to the month or year control after a view change that was started from it. */
function useViewFocus(
  view: CalendarView,
  focusAfterViewRef: { current: "month" | "year" | null },
  monthViewButtonRef: { current: HTMLButtonElement | null },
  yearViewButtonRef: { current: HTMLButtonElement | null },
) {
  useEffect(() => {
    if (!focusAfterViewRef.current) {
      return;
    }

    const target =
      focusAfterViewRef.current === "year"
        ? yearViewButtonRef
        : monthViewButtonRef;
    target.current?.focus();
    focusAfterViewRef.current = null;
  }, [view, focusAfterViewRef, monthViewButtonRef, yearViewButtonRef]);
}

/** Calendar cursor, the day/month/year view and its history, and the year range shown in year view. */
function usePickerCalendarView({
  parts,
  todayParts,
}: {
  parts: LocalParts;
  todayParts: LocalParts;
}) {
  const dayRefs = useRef(new Map<string, HTMLButtonElement>());
  const monthViewButtonRef = useRef<HTMLButtonElement>(null);
  const yearViewButtonRef = useRef<HTMLButtonElement>(null);
  const [cursor, setCursor] = useState(
    () => parts?.date ?? todayParts?.date ?? new Date(),
  );
  const [view, setView] = useState<CalendarView>("day");
  const [viewHistory, setViewHistory] = useState<
    { view: CalendarView; focus: "month" | "year" }[]
  >([]);
  const focusAfterViewRef = useRef<"month" | "year" | null>(null);
  const [yearRangeStart, setYearRangeStart] = useState(() => {
    const year =
      parts?.date.getUTCFullYear() ??
      todayParts?.date.getUTCFullYear() ??
      new Date().getUTCFullYear();

    return Math.floor(year / 12) * 12;
  });

  useViewFocus(view, focusAfterViewRef, monthViewButtonRef, yearViewButtonRef);

  function returnFromSelection() {
    const previous = viewHistory.at(-1);
    setViewHistory((history) => history.slice(0, -1));
    setView(previous?.view ?? "day");
    focusAfterViewRef.current = previous?.focus ?? "month";
  }

  return {
    dayRefs,
    monthViewButtonRef,
    yearViewButtonRef,
    cursor,
    setCursor,
    view,
    setView,
    viewHistory,
    setViewHistory,
    yearRangeStart,
    setYearRangeStart,
    returnFromSelection,
  };
}

export type PickerCalendarView = ReturnType<typeof usePickerCalendarView>;

export function usePickerCalendar({
  parts,
  todayParts,
  locale,
}: {
  parts: LocalParts;
  todayParts: LocalParts;
  locale: string;
}) {
  const view = usePickerCalendarView({ parts, todayParts });
  const { cursor, yearRangeStart } = view;

  return {
    ...view,
    days: calendarDays(cursor),
    monthOptions: monthOptionsFor(locale),
    yearOptions: Array.from(
      { length: 12 },
      (_, index) => yearRangeStart + index,
    ),
    displayedYear: cursor.getUTCFullYear(),
    displayedMonth: cursor.getUTCMonth(),
  };
}

type SelectionContext = {
  parts: LocalParts;
  todayParts: LocalParts;
  locale: string;
  dateFormat: SiteDateTime["dateFormat"];
  timeFormat: SiteDateTime["timeFormat"];
  dateText: string;
  timeText: string;
  commit: (dateValue: string, timeValue: string) => boolean;
  setCursor: (date: Date) => void;
};

/** The time-of-day to apply: the dialog's time, then the typed one, then the stored one, then midnight. */
function selectedTimeFor(
  draftTime: string,
  {
    parts,
    locale,
    timeFormat,
    timeText,
  }: Pick<SelectionContext, "parts" | "locale" | "timeFormat" | "timeText">,
): ClockTime {
  return (
    parseClock(draftTime) ??
    parseTime(timeText, locale, timeFormat) ??
    parseClock(parts?.time ?? "") ?? { hours: 0, minutes: 0 }
  );
}

/** The time being edited in the dialog and the actions that change the selected day or time. */
export function usePickerSelection(context: SelectionContext) {
  const {
    parts,
    todayParts,
    locale,
    dateFormat,
    timeFormat,
    dateText,
    commit,
    setCursor,
  } = context;
  const [draftTime, setDraftTime] = useState(() => parts?.time ?? "00:00");

  function selectCalendarDate(day: Date) {
    const selectedTime = selectedTimeFor(draftTime, context);

    setCursor(day);
    commit(
      formatDate(day, locale, dateFormat),
      formatTime(selectedTime, locale, timeFormat),
    );
  }

  function updateSelectedTime(nextTime: ClockTime) {
    setDraftTime(clockValue(nextTime));

    if (parseDate(dateText, locale, dateFormat)) {
      commit(dateText, formatTime(nextTime, locale, timeFormat));
    }
  }

  function selectToday() {
    const today = todayParts?.date;

    if (today) {
      selectCalendarDate(today);
    }
  }

  return {
    draftTime,
    setDraftTime,
    selectCalendarDate,
    updateSelectedTime,
    selectToday,
  };
}
