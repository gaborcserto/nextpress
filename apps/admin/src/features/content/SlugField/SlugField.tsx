import { useId } from "react";
import { FaLock } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Input } from "@/ui/primitives";

import styles from "./SlugField.module.css";

type SlugFieldProps = {
  id: string;
  label: string;
  prefix: string;
  value: string;
  error?: string;
  /** False while the URL still follows the title. */
  customized: boolean;
  onChangeAction: (value: string) => void;
  onMatchTitleAction: () => void;
  disabled?: boolean;
  readOnly?: boolean;
  /** Set for system pages whose URL cannot change; replaces the helper text. */
  lockedReason?: string;
};

/** URL input with a grey path prefix and helper text that says who owns the value. */
export function SlugField({
  id,
  label,
  prefix,
  value,
  error,
  customized,
  onChangeAction,
  onMatchTitleAction,
  disabled,
  readOnly,
  lockedReason,
}: SlugFieldProps) {
  const helperId = useId();

  return (
    <div className={styles.field}>
      <label htmlFor={id} className="label">
        <span className="label-text text-sm">{label}</span>
      </label>
      <div className={styles.group}>
        <span className={styles.prefix}>{prefix}</span>
        <Input
          id={id}
          className={styles.input}
          fullWidth
          value={value}
          required
          readOnly={readOnly}
          disabled={disabled}
          error={error}
          aria-describedby={helperId}
          onChange={(event) => onChangeAction(event.target.value)}
        />
      </div>
      <SlugHelper
        id={helperId}
        customized={customized}
        disabled={disabled}
        readOnly={readOnly}
        lockedReason={lockedReason}
        onMatchTitleAction={onMatchTitleAction}
      />
    </div>
  );
}

/** Says who owns the URL: the locked reason, the custom value with a reset action, or that it follows the title. */
function SlugHelper({
  id,
  customized,
  disabled,
  readOnly,
  lockedReason,
  onMatchTitleAction,
}: {
  id: string;
  customized: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  lockedReason?: string;
  onMatchTitleAction: () => void;
}) {
  const translate = useTranslations();

  return (
    <p id={id} className={styles.helper}>
      {lockedReason ? (
        <>
          <FaLock size={11} aria-hidden="true" /> {lockedReason}
        </>
      ) : customized ? (
        <>
          {translate("content.customUrl")} ·{" "}
          <button
            type="button"
            className={styles.matchButton}
            disabled={disabled || readOnly}
            onClick={onMatchTitleAction}
          >
            {translate("content.matchTitle")}
          </button>
        </>
      ) : (
        translate("content.urlFollowsTitle")
      )}
    </p>
  );
}
