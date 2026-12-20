import styles from "./MinimalLoadingSkeleton.module.css";

/** Minimal's loading placeholder: a headline, a featured block and a list. Shown only for the Minimal attribute. */
export function MinimalLoadingSkeleton() {
  return (
    <div className={styles.skeleton} aria-hidden="true">
      <div className={styles.headline} />
      <div className={styles.feature} />
      <div className={styles.line} />
      <div className={styles.line} />
      <div className={styles.line} />
    </div>
  );
}
