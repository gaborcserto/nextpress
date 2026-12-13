"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

import type { ReactNode } from "react";

import type { AdminLocale } from "./messages";

type LanguageContextValue = {
  locale: AdminLocale;
  setLocale: (locale: AdminLocale) => void;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function subscribe(onChange: () => void) {
  window.addEventListener("admin-locale-change", onChange);

  return () => window.removeEventListener("admin-locale-change", onChange);
}

function readLocale(): AdminLocale {
  return document.cookie
    .split(";")
    .some((cookie) => cookie.trim() === "admin-locale=hu")
    ? "hu"
    : "en";
}

function subscribeToNothing() {
  return () => {};
}

function defaultLocale(): AdminLocale {
  return "en";
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  const fallback = useSyncExternalStore<AdminLocale>(
    context ? subscribeToNothing : subscribe,
    context ? defaultLocale : readLocale,
    defaultLocale,
  );

  if (context) {
    return context;
  }

  if (process.env.NODE_ENV !== "test") {
    throw new Error("AdminLocaleProvider is required for Admin components");
  }

  return { locale: fallback, setLocale: setAdminLocale };
}

export function useAdminLocale(): AdminLocale {
  return useLanguage().locale;
}

export function setAdminLocale(locale: AdminLocale) {
  document.cookie = `admin-locale=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
  document.documentElement.lang = locale;
  window.dispatchEvent(
    new CustomEvent("admin-locale-change", { detail: locale }),
  );
}

export function AdminLocaleProvider({
  locale: initialLocale,
  children,
}: {
  locale: AdminLocale;
  children?: ReactNode;
}) {
  const [locale, setLocaleState] = useState(initialLocale);

  useEffect(() => {
    function synchronizeLocale(event: Event) {
      const nextLocale = (event as CustomEvent<AdminLocale>).detail;
      setLocaleState(nextLocale);
    }

    window.addEventListener("admin-locale-change", synchronizeLocale);

    return () => {
      window.removeEventListener("admin-locale-change", synchronizeLocale);
    };
  }, []);

  return (
    <LanguageContext.Provider value={{ locale, setLocale: setAdminLocale }}>
      {children}
    </LanguageContext.Provider>
  );
}
