import { FaArrowLeft } from "react-icons/fa";

import { AdminButton, AdminToggleButton } from "@/ui/primitives/Buttons";

import { parseTime, periodLabel } from "./publication-date-format";
import styles from "./PublicationDatePicker.module.css";

import type { ClockTime } from "./publication-date-format";
import type { PickerViewModel } from "./use-publication-picker";

/** Footer row of the calendar: Today or Back on the left, the hour, minute and period controls on the right. */
export function CalendarTimeRow({ picker }: { picker: PickerViewModel }) {
  const { text, view, timeFormat, selectToday, returnFromSelection } = picker;

  return (
    <div className={styles.timeRow}>
      {view === "day" ? (
        <AdminButton
          type="button"
          size="sm"
          variant="ghost"
          color="neutral"
          className={`${styles.iconControl} ${styles.todayButton}`}
          onClick={selectToday}
        >
          {text("today")}
        </AdminButton>
      ) : (
        <button
          type="button"
          className={styles.iconControl}
          aria-label={text("back")}
          title={text("back")}
          onClick={returnFromSelection}
        >
          <FaArrowLeft aria-hidden="true" />
        </button>
      )}
      <div className={styles.timeControls}>
        <TimeSteppers picker={picker} />
        {timeFormat.startsWith("12h") && <PeriodToggles picker={picker} />}
      </div>
    </div>
  );
}

function TimeSteppers({ picker }: { picker: PickerViewModel }) {
  return (
    <div className={styles.timePicker}>
      {(["Hour", "Minute"] as const).map((label) => (
        <TimeStepper key={label} picker={picker} label={label} />
      ))}
    </div>
  );
}

/** The time with one field replaced: the hour keeps the period in 12-hour mode, the minute keeps the hour. */
function timeWith(
  time: ClockTime,
  value: number,
  { hourField, twelveHour }: { hourField: boolean; twelveHour: boolean },
): ClockTime {
  if (!hourField) {
    return { hours: time.hours, minutes: value };
  }

  return {
    hours: twelveHour ? (value % 12) + (time.hours >= 12 ? 12 : 0) : value,
    minutes: time.minutes,
  };
}

/** The number a typed value stands for, or null while it is incomplete or out of range. */
function typedNumber(typed: string, limit: number, twelveHour: boolean) {
  if (
    !/^\d{1,2}$/.test(typed) ||
    (twelveHour && Number(typed) === 0) ||
    Number(typed) >= limit
  ) {
    return null;
  }

  return Number(typed);
}

/** The value a field shows: the hour in its 12-hour or 24-hour form, or the minute. */
function shownValue(
  time: ClockTime,
  { hourField, twelveHour }: { hourField: boolean; twelveHour: boolean },
) {
  if (!hourField) {
    return time.minutes;
  }

  return twelveHour ? time.hours % 12 || 12 : time.hours;
}

/** Hour or minute field of the time picker; typing and the arrow keys both step the selected time. */
function TimeStepper({
  picker,
  label,
}: {
  picker: PickerViewModel;
  label: "Hour" | "Minute";
}) {
  const { id, text, locale, timeFormat, draftTime, updateSelectedTime } =
    picker;
  const hourField = label === "Hour";
  const fieldLabel = hourField ? text("hour") : text("minute");
  const time = parseTime(draftTime, locale, timeFormat) ?? {
    hours: 0,
    minutes: 0,
  };

  const twelveHour = timeFormat.startsWith("12h");
  const current = shownValue(time, { hourField, twelveHour });
  const limit = hourField ? (twelveHour ? 12 : 24) : 60;

  const setValue = (value: number) =>
    updateSelectedTime(timeWith(time, value, { hourField, twelveHour }));

  return (
    <div>
      <label htmlFor={`${id}-${label.toLowerCase()}`}>{fieldLabel}</label>
      <span className={styles.stepper}>
        <input
          aria-label={fieldLabel}
          id={`${id}-${label.toLowerCase()}`}
          type="text"
          inputMode="numeric"
          value={String(current).padStart(2, "0")}
          onChange={(event) => {
            const value = typedNumber(event.target.value, limit, twelveHour);

            if (value !== null) {
              setValue(value);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              setValue(
                (current + (event.key === "ArrowUp" ? 1 : -1) + limit) % limit,
              );
            }
          }}
        />
      </span>
    </div>
  );
}

function PeriodToggles({ picker }: { picker: PickerViewModel }) {
  const { text, locale, timeFormat, draftTime, updateSelectedTime } = picker;

  return (
    <div
      className={styles.periodControl}
      role="group"
      aria-label={text("time")}
    >
      {["AM", "PM"].map((period) => {
        const time = parseTime(draftTime, locale, timeFormat) ?? {
          hours: 0,
          minutes: 0,
        };
        const selected = period === "AM" ? time.hours < 12 : time.hours >= 12;
        const label =
          period === "AM" ? periodLabel(9, locale) : periodLabel(21, locale);

        return (
          <AdminToggleButton
            key={period}
            type="button"
            size="sm"
            variant={selected ? "soft" : "outline"}
            pressed={selected}
            onClick={() => {
              const hours =
                period === "AM" ? time.hours % 12 : (time.hours % 12) + 12;
              updateSelectedTime({ ...time, hours });
            }}
          >
            {label ?? period}
          </AdminToggleButton>
        );
      })}
    </div>
  );
}
