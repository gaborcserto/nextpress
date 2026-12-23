import styles from "./archive-navigation.module.css";

// The outcome of the last batch: a polite status when it loaded, an alert when it failed.
export function LoadMoreStatus({
  message,
  error,
}: {
  message: string;
  error: string;
}) {
  return (
    <>
      {message ? (
        <p className={styles.batchStatus} role="status" aria-live="polite">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className={styles.batchError} role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
