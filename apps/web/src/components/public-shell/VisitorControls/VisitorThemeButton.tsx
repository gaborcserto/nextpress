import { useId } from "react";
import { IoMoonOutline, IoSunnyOutline } from "react-icons/io5";

import styles from "./VisitorControls.module.css";

import type { useMessages } from "@/lib/i18n/client";

// The light and dark switch: its accessible name says what a press will do.
export function VisitorThemeButton({
  mode,
  onToggle,
  text,
}: {
  mode: string;
  onToggle: () => void;
  text: ReturnType<typeof useMessages>;
}) {
  const themeLabelId = useId();

  return (
    <button
      type="button"
      className={styles.themeToggle}
      data-mode={mode}
      aria-labelledby={themeLabelId}
      onClick={onToggle}
    >
      <span className={styles.modeIcon} aria-hidden="true">
        <IoSunnyOutline className={styles.sun} />
        <IoMoonOutline className={styles.moon} />
      </span>
      <span id={themeLabelId} className="visually-hidden">
        <span className={styles.whenLight}>
          {text["appearance.switchToDark"]}
        </span>
        <span className={styles.whenDark}>
          {text["appearance.switchToLight"]}
        </span>
      </span>
      <span className={styles.themeLabel} aria-hidden="true">
        {text["appearance.label"]}
      </span>
      <span className={styles.themeState} aria-hidden="true">
        <span className={styles.whenLight}>{text["appearance.light"]}</span>
        <span className={styles.whenDark}>{text["appearance.dark"]}</span>
      </span>
    </button>
  );
}
