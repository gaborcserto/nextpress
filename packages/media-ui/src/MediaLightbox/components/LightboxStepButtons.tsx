import styles from "../MediaLightbox.module.css";
import { NextIcon, PreviousIcon } from "./LightboxIcons";

import type { MediaLightboxLabels } from "../MediaLightbox.types";

export function LightboxStepButtons({
  labels,
  onNavigate,
}: {
  labels: Pick<MediaLightboxLabels, "previous" | "next">;
  onNavigate: (direction: 1 | -1) => void;
}) {
  return (
    <>
      <button
        type="button"
        className={`${styles.control} ${styles.previous}`}
        aria-label={labels.previous}
        onClick={() => onNavigate(-1)}
      >
        <PreviousIcon />
      </button>
      <button
        type="button"
        className={`${styles.control} ${styles.next}`}
        aria-label={labels.next}
        onClick={() => onNavigate(1)}
      >
        <NextIcon />
      </button>
    </>
  );
}
