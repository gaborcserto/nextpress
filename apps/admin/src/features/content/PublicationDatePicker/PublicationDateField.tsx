import { FaCalendarAlt } from "react-icons/fa";

import { timeZoneShortName } from "@/lib/settings/admin-date-time";
import { AdminButton } from "@/ui/primitives/Buttons";
import Input from "@/ui/primitives/Input/Input";

import { formatDate, formatTime } from "./publication-date-format";
import styles from "./PublicationDatePicker.module.css";

import type { PickerViewModel } from "./use-publication-picker";

/** The typed date and time, the calendar trigger, and the validation or overlap messages below them. */
export function PublicationDateField({ picker }: { picker: PickerViewModel }) {
  const { fieldRef } = picker;

  return (
    <>
      <div className={styles.fields} ref={fieldRef}>
        <div className={styles.field}>
          <PickerTextInput picker={picker} />
          <PickerZoneSuffix picker={picker} />
          <PickerTrigger picker={picker} />
        </div>
      </div>
      <FieldMessages picker={picker} />
    </>
  );
}

function PickerTextInput({ picker }: { picker: PickerViewModel }) {
  const {
    id,
    text,
    locale,
    dateFormat,
    timeFormat,
    disabled,
    dateText,
    timeText,
    dateError,
    timeError,
    setInputRef,
    editText,
    blurCommit,
    commit,
  } = picker;

  return (
    <Input
      ref={setInputRef}
      id={`${id}-datetime`}
      type="text"
      autoComplete="off"
      aria-label={text("dateAndTime")}
      placeholder={`${formatDate(new Date(), locale, dateFormat)}, ${formatTime({ hours: 13, minutes: 30 }, locale, timeFormat)}`}
      value={dateText ? [dateText, timeText].filter(Boolean).join(", ") : ""}
      aria-invalid={Boolean(dateError || timeError)}
      aria-describedby={
        dateError
          ? `${id}-date-error`
          : timeError
            ? `${id}-time-error`
            : `${id}-zone`
      }
      disabled={disabled}
      fullWidth
      onChange={(event) => editText(event.target.value, event.currentTarget)}
      onBlur={blurCommit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit(dateText, timeText);
        }
      }}
    />
  );
}

function PickerZoneSuffix({ picker }: { picker: PickerViewModel }) {
  const { id, text, locale, timeZone } = picker;

  return (
    <span id={`${id}-zone`} className={styles.zoneSuffix}>
      <span aria-hidden="true">
        {timeZoneShortName(new Date().toISOString(), timeZone, locale)}
      </span>
      <span className="sr-only">
        {text("zone")} {timeZone}
      </span>
    </span>
  );
}

function PickerTrigger({ picker }: { picker: PickerViewModel }) {
  const {
    text,
    disabled,
    mode,
    triggerRef,
    dialogId,
    openPopover,
    closePopover,
  } = picker;

  return (
    <button
      ref={triggerRef}
      type="button"
      className={styles.iconButton}
      aria-label={text("calendar")}
      aria-haspopup="dialog"
      aria-expanded={mode === "calendar"}
      aria-controls={dialogId}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        if (mode === "calendar") {
          closePopover();
        } else {
          openPopover();
        }
      }}
    >
      <FaCalendarAlt aria-hidden="true" />
    </button>
  );
}

function FieldMessages({ picker }: { picker: PickerViewModel }) {
  const {
    text,
    dateError,
    timeError,
    mode,
    occurrences,
    clearTimeError,
    onValidityChange,
    onChange,
  } = picker;

  return (
    <>
      {(dateError || timeError) && !mode && (
        <p className={styles.error} role="alert">
          {dateError ? text(dateError) : timeError && text(timeError)}
        </p>
      )}
      {occurrences.length > 1 && !mode && (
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
