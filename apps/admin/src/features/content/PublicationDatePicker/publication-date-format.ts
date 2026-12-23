import { publicationWallTime } from "./publication-time";

import type { SiteDateTime } from "@nextpress/shared/site-date-time";

export type PickerMode = "calendar" | null;
export type CalendarView = "day" | "month" | "year";
export type ClockTime = { hours: number; minutes: number };

export function localDate(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month, day, 12));
}

export function dateKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function parseDate(
  value: string,
  locale: string,
  format: SiteDateTime["dateFormat"],
) {
  const input = value.trim();
  const yearFirst = /^(\d{4})[./-]\s*(\d{1,2})[./-]\s*(\d{1,2})\.?$/.exec(
    input,
  );
  const monthFirst =
    format === "localized" &&
    locale === "en-US" &&
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(input);

  const separated = /^([\d]{1,4})[./-]([\d]{1,2})[./-]([\d]{1,4})\.?$/.exec(
    input,
  );
  const values =
    yearFirst?.slice(1) ??
    (monthFirst
      ? [monthFirst[3], monthFirst[1], monthFirst[2]]
      : separated && format === "dmy"
        ? [separated[3], separated[2], separated[1]]
        : separated && format === "mdy"
          ? [separated[3], separated[1], separated[2]]
          : format === "localized"
            ? parseLongDate(input, locale)
            : null);

  if (!values) {
    return null;
  }

  const [year, month, day] = values.map(Number);
  const candidate = localDate(year, month - 1, day);

  if (
    year < 1000 ||
    year > 9999 ||
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function parseClock(value: string): ClockTime | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());

  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  return hours < 24 && minutes < 60 ? { hours, minutes } : null;
}

export function periodLabel(hour: 9 | 21, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    hour: "numeric",
    hourCycle: "h12",
  })
    .formatToParts(new Date(Date.UTC(2020, 0, 1, hour)))
    .find(({ type }) => type === "dayPeriod")?.value;
}

export function formatTime(time: ClockTime, locale: string, format: string) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    hourCycle: format.startsWith("12h") ? "h12" : "h23",
    hour: format.startsWith("12h") ? "numeric" : "2-digit",
    minute: "2-digit",
  }).format(new Date(Date.UTC(2020, 0, 1, time.hours, time.minutes)));
}

export function clockValue(time: ClockTime) {
  return [
    String(time.hours).padStart(2, "0"),
    String(time.minutes).padStart(2, "0"),
  ].join(":");
}

export function parseTime(value: string, locale: string, format: string) {
  const input = value.trim();
  const match = /(\d{1,2}):(\d{2})/.exec(input);

  if (!match) {
    return null;
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period =
    `${input.slice(0, match.index)} ${input.slice(match.index + match[0].length)}`
      .trim()
      .toLocaleLowerCase(locale);

  if (format.startsWith("12h") && period) {
    const morning = periodLabel(9, locale)?.toLocaleLowerCase(locale);
    const evening = periodLabel(21, locale)?.toLocaleLowerCase(locale);

    if (minutes >= 60 || hours < 1 || hours > 12) {
      return null;
    }

    if (period === morning) {
      return { hours: hours % 12, minutes };
    }

    if (period === evening) {
      return { hours: (hours % 12) + 12, minutes };
    }

    return null;
  }

  return hours < 24 && minutes < 60 ? { hours, minutes } : null;
}

export function formatDate(
  date: Date,
  locale: string,
  format: SiteDateTime["dateFormat"],
) {
  const { year, month, day } = {
    year: String(date.getUTCFullYear()),
    month: String(date.getUTCMonth() + 1).padStart(2, "0"),
    day: String(date.getUTCDate()).padStart(2, "0"),
  };

  if (format === "ymd-dots") {
    return `${year}.${month}.${day}.`;
  }

  if (format === "dmy") {
    return `${day}/${month}/${year}`;
  }

  if (format === "mdy") {
    return `${month}/${day}/${year}`;
  }

  if (format === "iso") {
    return `${year}-${month}-${day}`;
  }

  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    dateStyle: "long",
  }).format(date);
}

/** Month names in the locale, lower-cased for matching typed text. */
function monthNames(locale: string) {
  const formatter = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    month: "long",
  });

  return Array.from({ length: 12 }, (_, index) =>
    formatter
      .format(new Date(Date.UTC(2000, index, 1)))
      .toLocaleLowerCase(locale),
  );
}

/** Reads "December 16, 2026" or "2026. december 16." by locale month name. */
function parseLongDate(input: string, locale: string) {
  const year = /\b(\d{4})\b/.exec(input);

  if (!year) {
    return null;
  }

  const rest = input.replace(year[0], " ");
  const day = /\b(\d{1,2})\b/.exec(rest);
  const lowered = rest.toLocaleLowerCase(locale);
  const monthIndex = monthNames(locale).findIndex(
    (name) => name !== "" && lowered.includes(name),
  );

  if (!day || monthIndex < 0) {
    return null;
  }

  return [Number(year[1]), monthIndex + 1, Number(day[1])];
}

/** The time is the trailing token; everything before it belongs to the date. */
export function splitDateAndTime(value: string) {
  const text = value.trim();
  const time = /(\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?m\.?)?)$/i.exec(text);

  if (!time) {
    return { date: text, time: "" };
  }

  return {
    date: text.slice(0, time.index).replace(/[\s,]+$/, ""),
    time: time[1],
  };
}

export function toLocalParts(value: string | null, timeZone: string) {
  if (!value) {
    return null;
  }

  const local = publicationWallTime(value, timeZone);

  return {
    date: localDate(local.year, local.month - 1, local.day),
    dateKey: local.toPlainDate().toString(),
    time: local.toPlainTime().toString({ smallestUnit: "minute" }),
  };
}
