import { FaChevronLeft, FaChevronRight } from "react-icons/fa";

import { AdminButton } from "@/ui/primitives/Buttons";

import { dateKey, localDate, parseDate } from "./publication-date-format";
import styles from "./PublicationDatePicker.module.css";
import { CalendarTimeRow } from "./PublicationTimeControls";

import type { PickerViewModel } from "./use-publication-picker";

/** The calendar popover: messages, header, day or month/year grid, and the time controls. */
export function PublicationCalendarDialog({
  picker,
}: {
  picker: PickerViewModel;
}) {
  const { dialogId, dialogRef, text, view, setMode, closePopover } = picker;

  return (
    <dialog
      ref={dialogRef}
      id={dialogId}
      className={styles.dialog}
      popover="manual"
      aria-label={text("chooseDate")}
      onCancel={(event) => {
        event.preventDefault();
        closePopover();
      }}
      onClose={() => setMode(null)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          closePopover();
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          closePopover();
        }
      }}
    >
      <DialogMessages picker={picker} />
      <CalendarHeader picker={picker} />
      {view === "day" ? (
        <CalendarDayGrid picker={picker} />
      ) : (
        <CalendarSelectionGrid picker={picker} />
      )}
      <CalendarTimeRow picker={picker} />
    </dialog>
  );
}

function DialogMessages({ picker }: { picker: PickerViewModel }) {
  const {
    text,
    dateError,
    timeError,
    occurrences,
    clearTimeError,
    onValidityChange,
    onChange,
    closePopover,
  } = picker;

  return (
    <>
      {dateError && (
        <p className={styles.error} role="alert">
          {text(dateError)}
        </p>
      )}
      {timeError && (
        <p className={styles.error} role="alert">
          {text(timeError)}
        </p>
      )}
      {occurrences.length > 1 && (
        <div role="group" aria-label={text("overlap")}>
          {occurrences.map((occurrence, index) => (
            <AdminButton
              key={occurrence.instant}
              type="button"
              size="sm"
              onClick={() => {
                clearTimeError();
                onValidityChange?.(true);
                onChange(occurrence.instant);
                closePopover();
              }}
            >
              {index === 0 ? text("first") : text("second")} (UTC
              {occurrence.offset})
            </AdminButton>
          ))}
        </div>
      )}
    </>
  );
}

function CalendarHeader({ picker }: { picker: PickerViewModel }) {
  const { locale, cursor } = picker;
  const labels = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
  });

  return (
    <header className={styles.header}>
      <CalendarStepButton picker={picker} direction={-1} />
      <div className={styles.monthYear}>
        <MonthButton picker={picker} />
        <YearButton picker={picker} />
        <span className="sr-only" aria-live="polite">
          {labels.format(cursor)}
        </span>
      </div>
      <CalendarStepButton picker={picker} direction={1} />
    </header>
  );
}

/** Moves the calendar back or forward: by a month, by a year in month view, or by a 12-year range in year view. */
function CalendarStepButton({
  picker,
  direction,
}: {
  picker: PickerViewModel;
  direction: -1 | 1;
}) {
  const {
    text,
    view,
    setCursor,
    setYearRangeStart,
    displayedYear,
    displayedMonth,
  } = picker;
  const label =
    direction === -1
      ? view === "year"
        ? text("previousYearRange")
        : view === "month"
          ? text("previousYear")
          : text("previous")
      : view === "year"
        ? text("nextYearRange")
        : view === "month"
          ? text("nextYear")
          : text("next");

  return (
    <button
      className={styles.iconControl}
      type="button"
      aria-label={label}
      onClick={() =>
        view === "year"
          ? setYearRangeStart((start) => start + 12 * direction)
          : setCursor(
              localDate(
                displayedYear,
                displayedMonth + (view === "month" ? 12 : 1) * direction,
                1,
              ),
            )
      }
    >
      {direction === -1 ? <FaChevronLeft /> : <FaChevronRight />}
    </button>
  );
}

function MonthButton({ picker }: { picker: PickerViewModel }) {
  const {
    text,
    view,
    setView,
    setViewHistory,
    displayedMonth,
    monthOptions,
    monthViewButtonRef,
  } = picker;

  if (view !== "day") {
    return null;
  }

  return (
    <button
      ref={monthViewButtonRef}
      type="button"
      aria-label={`${text("month")}: ${monthOptions[displayedMonth]?.label}`}
      onClick={() => {
        setViewHistory((history) => [...history, { view, focus: "month" }]);
        setView("month");
      }}
    >
      {monthOptions[displayedMonth]?.label}
    </button>
  );
}

function YearButton({ picker }: { picker: PickerViewModel }) {
  const {
    text,
    view,
    setView,
    setViewHistory,
    setYearRangeStart,
    displayedYear,
    yearRangeStart,
    yearViewButtonRef,
  } = picker;

  return (
    <button
      ref={yearViewButtonRef}
      type="button"
      aria-label={text("year")}
      onClick={() => {
        setViewHistory((history) => [...history, { view, focus: "year" }]);
        setYearRangeStart(Math.floor(displayedYear / 12) * 12);
        setView("year");
      }}
    >
      {view === "year"
        ? `${yearRangeStart}–${yearRangeStart + 11}`
        : displayedYear}
    </button>
  );
}

const daySteps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

function CalendarDayGrid({ picker }: { picker: PickerViewModel }) {
  const { text, locale, dateFormat, dateText, days } = picker;
  const weekdayFormatter = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    timeZone: "UTC",
  });
  const dayLabelFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "full",
    timeZone: "UTC",
  });
  const dayNumberFormatter = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    timeZone: "UTC",
  });
  const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
    weekdayFormatter.format(localDate(2024, 0, index + 1)),
  );
  const draftDate = parseDate(dateText, locale, dateFormat);
  const draftDateKey = draftDate
    ? dateKey(localDate(draftDate.year, draftDate.month - 1, draftDate.day))
    : null;

  return (
    <div className={styles.grid} role="group" aria-label={text("chooseDay")}>
      {weekdayLabels.map((label, index) => (
        <span
          className={styles.weekday}
          key={`${label}-${index}`}
          aria-hidden="true"
        >
          {label}
        </span>
      ))}
      {days.map((day) => (
        <DayButton
          key={dateKey(day)}
          picker={picker}
          day={day}
          draftDateKey={draftDateKey}
          label={dayLabelFormatter.format(day)}
          number={dayNumberFormatter.format(day)}
        />
      ))}
    </div>
  );
}

function registerDayRef(
  refs: Map<string, HTMLButtonElement>,
  key: string,
  node: HTMLButtonElement | null,
) {
  if (node) {
    refs.set(key, node);
  } else {
    refs.delete(key);
  }
}

/** One day of the month grid; the arrow keys move the focus one day or one week at a time. */
function DayButton({
  picker,
  day,
  draftDateKey,
  label,
  number,
}: {
  picker: PickerViewModel;
  day: Date;
  draftDateKey: string | null;
  label: string;
  number: string;
}) {
  const { cursor, today, dayRefs, setCursor, selectCalendarDate } = picker;
  const key = dateKey(day);

  return (
    <button
      ref={(node) => registerDayRef(dayRefs.current, key, node)}
      type="button"
      data-outside={day.getUTCMonth() !== cursor.getUTCMonth()}
      data-today={key === today}
      aria-pressed={draftDateKey === key}
      aria-label={label}
      tabIndex={key === (draftDateKey || today) ? 0 : -1}
      onKeyDown={(event) => {
        const delta = daySteps[event.key];

        if (delta === undefined) {
          return;
        }

        event.preventDefault();
        const next = localDate(
          day.getUTCFullYear(),
          day.getUTCMonth(),
          day.getUTCDate() + delta,
        );
        setCursor(next);
        requestAnimationFrame(() =>
          dayRefs.current.get(dateKey(next))?.focus(),
        );
      }}
      onClick={() => {
        selectCalendarDate(day);
      }}
    >
      {number}
    </button>
  );
}

const selectionSteps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -3,
  ArrowDown: 3,
};

function CalendarSelectionGrid({ picker }: { picker: PickerViewModel }) {
  const { text, view, monthOptions, yearOptions } = picker;

  return (
    <div
      className={styles.selectionGrid}
      role="group"
      aria-label={view === "month" ? text("month") : text("year")}
    >
      {(view === "month" ? monthOptions : yearOptions).map((item) => (
        <SelectionButton
          key={typeof item === "number" ? item : item.label}
          picker={picker}
          item={item}
        />
      ))}
    </div>
  );
}

function SelectionButton({
  picker,
  item,
}: {
  picker: PickerViewModel;
  item: PickerViewModel["monthOptions"][number] | number;
}) {
  const { setCursor, setView, displayedYear, displayedMonth } = picker;
  const label = typeof item === "number" ? String(item) : item.label;
  const selected =
    typeof item === "number"
      ? item === displayedYear
      : item.value === displayedMonth;

  return (
    <button
      type="button"
      aria-pressed={selected}
      tabIndex={selected ? 0 : -1}
      onKeyDown={(event) => {
        const offset = selectionSteps[event.key];

        if (offset === undefined) {
          return;
        }

        const buttons = Array.from(
          event.currentTarget.parentElement?.querySelectorAll("button") ?? [],
        );
        const nextIndex = buttons.indexOf(event.currentTarget) + offset;

        if (nextIndex >= 0 && nextIndex < buttons.length) {
          event.preventDefault();
          buttons[nextIndex]?.focus();
        }
      }}
      onClick={() => {
        if (typeof item === "number") {
          setCursor(localDate(item, displayedMonth, 1));
          setView("month");
        } else {
          setCursor(localDate(displayedYear, item.value, 1));
          setView("day");
        }
      }}
    >
      {label}
    </button>
  );
}
