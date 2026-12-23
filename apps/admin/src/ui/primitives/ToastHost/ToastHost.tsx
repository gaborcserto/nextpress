"use client";

import { useState } from "react";
import { createPortal } from "react-dom";

import { useTranslations } from "@/lib/i18n/use-translations";

import { groupByPosition, markExiting, removeToast } from "./toast-state";
import { POSITIONS, type ToastHostConfig } from "./ToastHost.types";
import { ToastViewport } from "./ToastViewport";
import { usePortalTarget } from "./use-toast-portal";
import { useToastStream } from "./use-toast-stream";

const DEFAULT_CONFIG: Required<ToastHostConfig> = {
  placement: "top-center",
  duration: 4000,
  maxVisible: 3,
  gap: 10,
  offset: 16,
  dismissible: true,
  pauseOnHover: true,
  stackMode: "collapsed",
};

export function ToastHost(config: ToastHostConfig = {}) {
  const translate = useTranslations();
  const settings = { ...DEFAULT_CONFIG, ...config };
  const [expanded, setExpanded] = useState(false);
  const portalTarget = usePortalTarget();
  const { toasts, setToasts } = useToastStream({
    placement: settings.placement,
    configPlacement: config.placement,
    duration: settings.duration,
  });

  if (!portalTarget) {
    return null;
  }

  const groups = groupByPosition(toasts);

  return createPortal(
    <>
      {POSITIONS.map((position) => (
        <ToastViewport
          key={position}
          position={position}
          toasts={groups[position]}
          settings={settings}
          expanded={expanded}
          onExpandedChange={setExpanded}
          onExited={(id) => setToasts((current) => removeToast(current, id))}
          onClose={(id) => setToasts((current) => markExiting(current, id))}
          dismissLabel={translate("general.dismissNotification")}
        />
      ))}
    </>,
    portalTarget,
  );
}
