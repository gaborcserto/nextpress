"use client";

import {
  useColorModePreference,
  useLocale,
  useMessages,
} from "@/lib/i18n/client";

import { savePreference } from "./visitor-preferences";
import styles from "./VisitorControls.module.css";
import { VisitorLanguageChoice } from "./VisitorLanguageChoice";
import { VisitorThemeButton } from "./VisitorThemeButton";

// The language and light/dark controls of the public header.
export function VisitorControls() {
  const { mode, setMode } = useColorModePreference();
  const locale = useLocale();
  const text = useMessages();

  function toggleMode() {
    const dark =
      mode === "dark" ||
      (mode === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    const nextMode = dark ? "light" : "dark";

    savePreference("np-color-mode", nextMode);
    document.documentElement.dataset.colorMode = nextMode;
    setMode(nextMode);
  }

  return (
    <div className={styles.controls}>
      <VisitorLanguageChoice locale={locale} text={text} />
      <VisitorThemeButton mode={mode} onToggle={toggleMode} text={text} />
    </div>
  );
}
