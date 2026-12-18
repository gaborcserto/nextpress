"use client";

import {
  DEFAULT_SITE_DATE_TIME,
  formatSiteDateTime,
  type SiteDateTime,
} from "@nextpress/shared/site-date-time";
import { createContext, useContext, type ReactNode } from "react";

import { useAdminLocale } from "@/lib/i18n/admin-locale";

export const AdminDateTimeContext = createContext<SiteDateTime | null>(
  DEFAULT_SITE_DATE_TIME,
);

export function AdminDateTimeProvider({
  settings,
  children,
}: {
  settings: SiteDateTime | null;
  children: ReactNode;
}) {
  return (
    <AdminDateTimeContext.Provider value={settings}>
      {children}
    </AdminDateTimeContext.Provider>
  );
}

export function useAdminDateLocale() {
  return useAdminLocale() === "hu" ? "hu" : "en-US";
}

export function useAdminSiteDateTime(): SiteDateTime {
  return useContext(AdminDateTimeContext) ?? DEFAULT_SITE_DATE_TIME;
}

export function useAdminTimestampFormatter() {
  const settings = useAdminSiteDateTime();
  const locale = useAdminDateLocale();

  return (value: string) => formatSiteDateTime(value, settings, locale);
}

export function AdminTimestamp({ value }: { value: string }) {
  const formatTimestamp = useAdminTimestampFormatter();

  return <time dateTime={value}>{formatTimestamp(value)}</time>;
}

export function timeZoneShortName(
  value: string,
  timeZone: string,
  locale: string,
) {
  const parts = new Intl.DateTimeFormat(locale, {
    timeZone,
    timeZoneName: "short",
  }).formatToParts(new Date(value));

  return parts.find((part) => part.type === "timeZoneName")?.value ?? timeZone;
}

/** Date and time followed by a small zone suffix, e.g. "… 09:00 UTC". */
export function AdminTimestampWithZone({ value }: { value: string }) {
  const formatTimestamp = useAdminTimestampFormatter();
  const settings = useAdminSiteDateTime();
  const locale = useAdminDateLocale();
  const zone = timeZoneShortName(value, settings.timeZone, locale);

  return (
    <time dateTime={value} className="admin-timestamp-zone">
      {formatTimestamp(value)}
      <span className="admin-timestamp-zone-suffix"> {zone}</span>
    </time>
  );
}

const relativeUnits = [
  ["year", 365 * 24 * 60 * 60],
  ["month", 30 * 24 * 60 * 60],
  ["week", 7 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
] as const;

export function formatRelativeTime(
  value: string,
  locale: string,
  now = Date.now(),
): string {
  const seconds = Math.round((Date.parse(value) - now) / 1000);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

  for (const [unit, size] of relativeUnits) {
    if (Math.abs(seconds) >= size) {
      return formatter.format(Math.round(seconds / size), unit);
    }
  }

  return formatter.format(0, "minute");
}

/**
 * Relative time for lists ("3 weeks ago"); the full, zone-aware date is kept
 * in the tooltip so the exact moment stays one hover away.
 */
export function RelativeTime({ value }: { value: string }) {
  const formatTimestamp = useAdminTimestampFormatter();
  const locale = useAdminDateLocale();

  return (
    <time dateTime={value} title={formatTimestamp(value)}>
      {formatRelativeTime(value, locale)}
    </time>
  );
}
