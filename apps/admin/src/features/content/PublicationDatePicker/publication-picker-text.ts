import { useEffect, useRef, useState } from "react";

import {
  clockValue,
  dateKey,
  formatDate,
  formatTime,
  localDate,
  parseClock,
  parseDate,
  parseTime,
  splitDateAndTime,
} from "./publication-date-format";
import { resolvePublicationTime } from "./publication-time";

import type { SiteDateTime } from "@nextpress/shared/site-date-time";

import type { createAdminTranslations } from "@/lib/i18n/messages";

import type { LocalParts } from "./publication-picker-shared";

export type PickerText = ReturnType<
  typeof createAdminTranslations<"publicationDate">
>;
type Occurrence = ReturnType<typeof resolvePublicationTime>[number];
type TimeIssue = "invalidTime" | "overlap" | "gap" | "";

export type PickerInput = {
  value: string | null;
  parts: LocalParts;
  todayParts: LocalParts;
  locale: string;
  timeZone: string;
  dateFormat: SiteDateTime["dateFormat"];
  timeFormat: SiteDateTime["timeFormat"];
  onChange: (value: string | null) => void;
  onValidityChange?: (valid: boolean) => void;
  text: PickerText;
};

function initialDateText(
  parts: LocalParts,
  locale: string,
  dateFormat: SiteDateTime["dateFormat"],
) {
  return parts ? formatDate(parts.date, locale, dateFormat) : "";
}

function initialTimeText(
  parts: LocalParts,
  locale: string,
  timeFormat: SiteDateTime["timeFormat"],
) {
  return parts?.time
    ? formatTime(
        parseClock(parts.time) ?? { hours: 0, minutes: 0 },
        locale,
        timeFormat,
      )
    : "";
}

/** The text, errors and overlap choices shown by the field, with refs to the inputs that carry validity. */
function usePickerTextState(input: PickerInput) {
  const { value, parts, locale, dateFormat, timeFormat } = input;
  const dateInput = useRef<HTMLInputElement>(null);
  const timeInput = useRef<HTMLInputElement>(null);
  const [occurrences, setOccurrences] = useState<Occurrence[]>([]);
  const [previousValue, setPreviousValue] = useState(value);
  const [dateText, setDateText] = useState(() =>
    initialDateText(parts, locale, dateFormat),
  );
  const [timeText, setTimeText] = useState(() =>
    initialTimeText(parts, locale, timeFormat),
  );
  const [dateError, setDateError] = useState<"invalidDate" | "">("");
  const [timeError, setTimeError] = useState<TimeIssue>("");

  if (value !== previousValue) {
    setPreviousValue(value);
    setDateText(initialDateText(parts, locale, dateFormat));
    setTimeText(initialTimeText(parts, locale, timeFormat));
    setDateError("");
    setTimeError("");
    setOccurrences([]);
  }

  // Both fields share one input, so one element carries the validity of the date and the time.
  const setInputRef = (element: HTMLInputElement | null) => {
    dateInput.current = element;
    timeInput.current = element;
  };

  return {
    dateInput,
    timeInput,
    setInputRef,
    dateText,
    timeText,
    setDateText,
    setTimeText,
    dateError,
    setDateError,
    timeError,
    setTimeError,
    occurrences,
    setOccurrences,
  };
}

export type PickerTextState = ReturnType<typeof usePickerTextState>;

/** Keeps the custom validity messages on the inputs in step with the errors that are shown. */
function usePickerValidity(state: PickerTextState, text: PickerText) {
  const { dateError, timeError, dateInput, timeInput } = state;

  useEffect(() => {
    dateInput.current?.setCustomValidity(dateError ? text(dateError) : "");
    timeInput.current?.setCustomValidity(timeError ? text(timeError) : "");
  }, [dateError, timeError, text, dateInput, timeInput]);
}

/** Clears the time issue and its validity message. */
function timeIssueCommands(state: PickerTextState, text: PickerText) {
  const { timeInput, setOccurrences, setTimeError } = state;

  function clearTimeError() {
    setOccurrences([]);
    setTimeError("");
    timeInput.current?.setCustomValidity("");
  }

  function rejectTime(
    issue: "invalidTime" | "overlap" | "gap",
    matches: Occurrence[],
  ) {
    setOccurrences(matches);
    setTimeError(issue);
    timeInput.current?.setCustomValidity(text(issue));

    return false;
  }

  return { clearTimeError, rejectTime };
}

/** Resolves a local date and time to the stored instant, or reports the overlap or gap it falls into. */
function instantCommands(
  input: PickerInput,
  state: PickerTextState,
  { clearTimeError, rejectTime }: ReturnType<typeof timeIssueCommands>,
) {
  const {
    parts,
    timeZone,
    locale,
    dateFormat,
    timeFormat,
    onChange,
    onValidityChange,
  } = input;
  const { dateInput, setDateText, setTimeText, setDateError } = state;

  function resolveInstant(local: string) {
    const matches = resolvePublicationTime(local, timeZone);

    if (matches.length !== 1) {
      return rejectTime(matches.length ? "overlap" : "gap", matches);
    }

    clearTimeError();
    onValidityChange?.(true);
    onChange(matches[0].instant);

    return true;
  }

  function applyParsed(
    date: { year: number; month: number; day: number },
    time: { hours: number; minutes: number },
  ) {
    const day = localDate(date.year, date.month - 1, date.day);
    const clock = clockValue(time);
    const key = dateKey(day);

    setDateText(formatDate(day, locale, dateFormat));
    setTimeText(formatTime(time, locale, timeFormat));
    setDateError("");
    dateInput.current?.setCustomValidity("");

    // A visit to an existing minute preserves both its occurrence and its precision.
    if (parts?.dateKey === key && parts.time === clock) {
      clearTimeError();
      onValidityChange?.(true);

      return true;
    }

    return resolveInstant(`${key}T${clock}`);
  }

  return { applyParsed };
}

/** Validates typed text and commits it to the stored instant, resolving overlapping or skipped local times. */
function commitCommands(input: PickerInput, state: PickerTextState) {
  const { dateFormat, timeFormat, locale, text, onValidityChange } = input;
  const { dateInput, timeInput, setDateError, setTimeError } = state;
  const issues = timeIssueCommands(state, text);
  const { applyParsed } = instantCommands(input, state, issues);

  function commit(dateValue: string, timeValue: string) {
    onValidityChange?.(false);
    const date = parseDate(dateValue, locale, dateFormat);
    const time = parseTime(timeValue, locale, timeFormat);

    if (!date) {
      setDateError("invalidDate");
      dateInput.current?.setCustomValidity(text("invalidDate"));

      return false;
    }

    if (!time) {
      setTimeError("invalidTime");
      timeInput.current?.setCustomValidity(text("invalidTime"));

      return false;
    }

    return applyParsed(date, time);
  }

  return { clearTimeError: issues.clearTimeError, commit };
}

/** Editing, clearing and blur behavior for the typed date and time. */
function editCommands(
  input: PickerInput,
  state: PickerTextState,
  { clearTimeError, commit }: ReturnType<typeof commitCommands>,
) {
  const { locale, dateFormat, timeFormat, onChange, onValidityChange } = input;
  const {
    dateInput,
    dateText,
    timeText,
    setDateText,
    setTimeText,
    setDateError,
    setTimeError,
    setOccurrences,
  } = state;

  function clearDate() {
    onValidityChange?.(true);
    onChange(null);
    setDateText("");
    setTimeText("");
    setDateError("");
    dateInput.current?.setCustomValidity("");
    clearTimeError();
  }

  function editText(raw: string, element: HTMLInputElement) {
    const { date: nextDate, time: nextClock } = splitDateAndTime(raw);
    setDateText(nextDate);
    setTimeText(nextClock);
    setDateError("");
    setTimeError("");
    onValidityChange?.(false);
    element.setCustomValidity("");
    setOccurrences([]);

    if (
      parseDate(nextDate, locale, dateFormat) &&
      parseTime(nextClock, locale, timeFormat)
    ) {
      commit(nextDate, nextClock);
    }
  }

  function blurCommit() {
    if (!dateText.trim() && !timeText.trim()) {
      clearDate();
    } else {
      commit(dateText, timeText);
    }
  }

  return { clearDate, editText, blurCommit };
}

/** Date and time text as typed, with validation, commit to the stored instant and the overlap or gap resolution. */
export function usePickerText(input: PickerInput) {
  const state = usePickerTextState(input);
  usePickerValidity(state, input.text);
  const commits = commitCommands(input, state);

  return {
    dateInput: state.dateInput,
    timeInput: state.timeInput,
    setInputRef: state.setInputRef,
    dateText: state.dateText,
    timeText: state.timeText,
    setDateText: state.setDateText,
    setTimeText: state.setTimeText,
    dateError: state.dateError,
    setDateError: state.setDateError,
    timeError: state.timeError,
    setTimeError: state.setTimeError,
    occurrences: state.occurrences,
    setOccurrences: state.setOccurrences,
    ...commits,
    ...editCommands(input, state, commits),
  };
}
