"use client";

import { createContext, useContext } from "react";

import type { ReactNode } from "react";

export type ThemePreference = "light" | "dark" | "system";

const ThemePreferenceContext = createContext<ThemePreference>("system");

/**
 * The root layout reads the theme cookie on the server and provides it here. The theme control
 * uses it as its server snapshot, so the markup and hydration agree with the stored preference.
 */
export function ThemePreferenceProvider({
  initialPreference,
  children,
}: {
  initialPreference: ThemePreference;
  children: ReactNode;
}) {
  return (
    <ThemePreferenceContext.Provider value={initialPreference}>
      {children}
    </ThemePreferenceContext.Provider>
  );
}

export function useInitialThemePreference() {
  return useContext(ThemePreferenceContext);
}
