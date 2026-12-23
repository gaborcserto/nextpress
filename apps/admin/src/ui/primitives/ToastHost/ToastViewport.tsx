import { type FocusEvent } from "react";
import {
  FaCheckCircle,
  FaExclamationCircle,
  FaExclamationTriangle,
  FaInfoCircle,
  FaTimesCircle,
} from "react-icons/fa";

import { type ToastPosition, type ToastType } from "@/ui/utils";

import { FadeTransition } from "../FadeTransition";
import styles from "./ToastHost.module.css";
import { type ActiveToast, type ToastHostConfig } from "./ToastHost.types";

const STATUS_ICONS = {
  success: FaCheckCircle,
  error: FaTimesCircle,
  warning: FaExclamationTriangle,
  info: FaInfoCircle,
  attention: FaExclamationCircle,
} satisfies Record<Exclude<ToastType, "loading">, typeof FaInfoCircle>;

/** The toasts of one screen corner, newest first, limited to the visible count. */
export function ToastViewport({
  position,
  toasts,
  settings,
  expanded,
  onExpandedChange,
  onExited,
  onClose,
  dismissLabel,
}: {
  position: ToastPosition;
  toasts: ActiveToast[];
  settings: Required<ToastHostConfig>;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onExited: (id: number) => void;
  onClose: (id: number) => void;
  dismissLabel: string;
}) {
  const group = toasts.slice(-settings.maxVisible).reverse();

  if (!group.length) {
    return null;
  }

  return (
    <div
      className={`${styles.viewport} ${styles[`placement-${position}`]}`}
      data-stack-mode={settings.stackMode}
      data-placement={position}
      data-expanded={expanded || settings.stackMode === "expanded"}
      style={
        {
          "--toast-gap": `${settings.gap}px`,
          "--toast-offset": `${settings.offset}px`,
        } as React.CSSProperties
      }
      {...expansionHandlers(settings.pauseOnHover, onExpandedChange)}
    >
      <ToastGroup
        group={group}
        settings={settings}
        onExited={onExited}
        onClose={onClose}
        dismissLabel={dismissLabel}
      />
    </div>
  );
}

/** Hover and focus expand a collapsed stack so each toast can be read and reached. */
function expansionHandlers(
  pauseOnHover: boolean,
  onExpandedChange: (expanded: boolean) => void,
) {
  return {
    onPointerEnter: () => {
      if (pauseOnHover) {
        onExpandedChange(true);
      }
    },
    onPointerLeave: () => onExpandedChange(false),
    onFocusCapture: () => onExpandedChange(true),
    onBlurCapture: (event: FocusEvent<HTMLDivElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        onExpandedChange(false);
      }
    },
  };
}

/** The transitioning toasts of one corner, each removed from state once its exit finishes. */
function ToastGroup({
  group,
  settings,
  onExited,
  onClose,
  dismissLabel,
}: {
  group: ActiveToast[];
  settings: Required<ToastHostConfig>;
  onExited: (id: number) => void;
  onClose: (id: number) => void;
  dismissLabel: string;
}) {
  return (
    <>
      {group.map((toast) => (
        <FadeTransition
          key={toast.id}
          in={toast.isIn}
          duration={180}
          onExitedAction={() => onExited(toast.id)}
        >
          <ToastItem
            toast={toast}
            dismissible={settings.dismissible}
            dismissLabel={dismissLabel}
            onClose={() => onClose(toast.id)}
          />
        </FadeTransition>
      ))}
    </>
  );
}

/** One toast: its status icon, text, and an optional dismiss button. */
function ToastItem({
  toast,
  dismissible,
  dismissLabel,
  onClose,
}: {
  toast: ActiveToast;
  dismissible: boolean;
  dismissLabel: string;
  onClose: () => void;
}) {
  return (
    <div
      className={styles.toast}
      data-status={toast.type}
      role={toast.type === "error" ? "alert" : "status"}
      aria-live={toast.type === "error" ? "assertive" : "polite"}
      aria-atomic="true"
    >
      <ToastIcon type={toast.type} />
      <div className={styles.message}>
        <div className={styles.title}>{toast.msg}</div>
        {toast.desc && <div className={styles.description}>{toast.desc}</div>}
      </div>
      {dismissible && (
        <button
          className={styles.close}
          type="button"
          aria-label={dismissLabel}
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </div>
  );
}

function ToastIcon({ type }: { type: ToastType }) {
  if (type === "loading") {
    return <span className={styles.spinner} aria-hidden="true" />;
  }

  const StatusIcon = STATUS_ICONS[type];

  return (
    <span className={styles.icon} data-status={type} aria-hidden="true">
      <StatusIcon />
    </span>
  );
}
