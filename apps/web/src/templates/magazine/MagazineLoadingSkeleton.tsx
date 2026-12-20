import styles from "./MagazineLoadingSkeleton.module.css";

/** Magazine's loading placeholder: a masthead rule, a lead block beside a stack of stories. */
export function MagazineLoadingSkeleton() {
  return (
    <div className={styles.skeleton} aria-hidden="true">
      <div className={styles.rule} />
      <div className={styles.lead} />
      <div className={styles.stack}>
        <div className={styles.story} />
        <div className={styles.story} />
        <div className={styles.story} />
      </div>
    </div>
  );
}
