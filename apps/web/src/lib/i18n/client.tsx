"use client";

import {
  DEFAULT_SITE_DATE_TIME,
  formatSiteDateTime,
  type SiteDateTime,
} from "@nextpress/shared/site-date-time";
import Link from "next/link";
import { createContext, useContext, useState } from "react";

import {
  createTranslations,
  getMessage,
  getMessages,
  storyCountLabel,
} from "./messages";
import { localizedHref, pathLocale } from "./routing";

import type { ComponentProps, MouseEvent, ReactNode } from "react";

import type {
  Locale,
  MessageKey,
  MessageNamespace,
  NamespaceMessageKey,
} from "./messages";

const ModeContext = createContext({
  mode: "system",
  setMode: (_mode: string) => {},
});

export function PreferenceProvider({
  mode,
  children,
}: {
  mode: string;
  children: ReactNode;
}) {
  const [selectedMode, setMode] = useState(mode);

  return (
    <ModeContext.Provider value={{ mode: selectedMode, setMode }}>
      {children}
    </ModeContext.Provider>
  );
}

export function useColorModePreference() {
  return useContext(ModeContext);
}

const SiteDateTimeContext = createContext(DEFAULT_SITE_DATE_TIME);

const LocaleContext = createContext<Locale>("en");

export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
  );
}

export function SiteDateTimeProvider({
  settings = DEFAULT_SITE_DATE_TIME,
  children,
}: {
  settings?: SiteDateTime;
  children: ReactNode;
}) {
  return (
    <SiteDateTimeContext.Provider value={settings}>
      {children}
    </SiteDateTimeContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}

export function useTranslations(): (
  key: MessageKey,
  values?: Readonly<Record<string, string | number>>,
) => string;
export function useTranslations<Namespace extends MessageNamespace>(
  namespace: Namespace,
): (
  key: NamespaceMessageKey<Namespace>,
  values?: Readonly<Record<string, string | number>>,
) => string;
export function useTranslations(namespace?: MessageNamespace) {
  const locale = useLocale();

  return namespace
    ? createTranslations(locale, namespace)
    : createTranslations(locale);
}

export function useFormatter() {
  const locale = useLocale();

  return {
    number: (value: number, options?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(locale, options).format(value),
    date: (value: Date | number, options?: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(locale, options).format(value),
  };
}

export function useMessages() {
  return getMessages(useLocale());
}

export function UiText({ id }: { id: MessageKey }) {
  return getMessage(useLocale(), id);
}

export function LocalizedDate({ value }: { value: string }) {
  const locale = useContext(LocaleContext);
  const dateTime = useContext(SiteDateTimeContext);

  return (
    <time dateTime={value}>{formatSiteDateTime(value, dateTime, locale)}</time>
  );
}

export function UiNav({
  label,
  children,
  ...props
}: Omit<React.ComponentProps<"nav">, "aria-label"> & { label: MessageKey }) {
  const locale = useLocale();

  return (
    <nav {...props} aria-label={getMessage(locale, label)}>
      {children}
    </nav>
  );
}

export function LocaleLink({
  href,
  onClick,
  ...props
}: ComponentProps<typeof Link>) {
  const locale = useLocale();

  function localizeDestination(path: string) {
    return pathLocale(path.split(/[?#]/)[0] ?? "")
      ? path
      : localizedHref(path, locale);
  }

  const destination =
    typeof href === "string"
      ? localizeDestination(href)
      : {
          ...href,
          pathname: href.pathname
            ? localizeDestination(href.pathname)
            : href.pathname,
        };

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    const target = new URL(event.currentTarget.href);
    const targetLocale = pathLocale(target.pathname);

    if (
      !event.defaultPrevented &&
      event.button === 0 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey &&
      !event.currentTarget.hasAttribute("download") &&
      (!event.currentTarget.target || event.currentTarget.target === "_self") &&
      target.origin === window.location.origin &&
      targetLocale &&
      targetLocale !== locale
    ) {
      // Root layouts persist across client transitions; crossing locales needs fresh HTML.
      event.preventDefault();
      window.location.assign(target.href);
    }
  }

  return <Link {...props} href={destination} onClick={handleClick} />;
}

/** "1 story" or "2 stories" for a count, in the current locale. Server components render it through this client boundary. */
export function StoryCount({ count }: { count: number }) {
  return storyCountLabel(useLocale(), count);
}
