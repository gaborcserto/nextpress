"use client";

import { useSyncExternalStore } from "react";
import { FiCheck, FiMonitor, FiMoon, FiSun } from "react-icons/fi";

import { useTranslations } from "@/lib/i18n/use-translations";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "@/ui/primitives/Dropdown";

import { useInitialThemePreference } from "./ThemePreferenceContext";

import type { ThemeToggleProps } from "./ThemeToggle.types";

const modes = [
  { value: "light", label: "settings.light", icon: FiSun },
  { value: "dark", label: "settings.dark", icon: FiMoon },
  { value: "system", label: "settings.system", icon: FiMonitor },
] as const;

function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  return () => observer.disconnect();
}

function themePreference() {
  return document.documentElement.getAttribute("data-theme") ?? "system";
}

function changePreference(value: (typeof modes)[number]["value"]) {
  if (value === "system") {
    document.documentElement.removeAttribute("data-theme");
    document.cookie = "theme=; path=/; max-age=0; SameSite=Lax";

    return;
  }

  document.documentElement.setAttribute("data-theme", value);
  document.cookie = `theme=${value}; path=/; max-age=31536000; SameSite=Lax`;
}

export default function ThemeToggle({ className = "" }: ThemeToggleProps) {
  const translate = useTranslations();
  const initialPreference = useInitialThemePreference();

  const preference = useSyncExternalStore(
    subscribeToTheme,
    themePreference,
    () => initialPreference,
  );
  const mode = modes.find(({ value }) => value === preference) ?? modes[2];
  const Icon = mode.icon;

  return (
    <Dropdown className={className}>
      <DropdownTrigger
        ariaLabel={translate("general.currentTheme", {
          mode: translate(mode.label),
        })}
        className="admin-theme-trigger admin-button-square"
      >
        <Icon size={19} aria-hidden="true" />
      </DropdownTrigger>
      <DropdownMenu aria-label={translate("general.theme")}>
        {modes.map(({ value, label, icon: ModeIcon }) => (
          <DropdownItem
            itemKey={value}
            key={value}
            role="menuitemradio"
            aria-checked={value === mode.value}
            startIcon={<ModeIcon />}
            endIcon={value === mode.value ? <FiCheck /> : undefined}
            onClick={() => changePreference(value)}
          >
            {translate(label)}
          </DropdownItem>
        ))}
      </DropdownMenu>
    </Dropdown>
  );
}
