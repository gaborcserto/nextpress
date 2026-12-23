import { useCallback, useRef, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

import styles from "./Tooltip.module.css";
import { tooltipHandlers } from "./use-tooltip-handlers";
import { useTooltipMachine } from "./use-tooltip-machine";
import { useTooltipPosition } from "./use-tooltip-position";

type TooltipProps = {
  id: string;
  as?: "div" | "span";
  className?: string;
  touchPreview?: boolean;
  content: ReactNode;
  enabled?: boolean;
  delayDuration?: number;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
};

export function Tooltip({
  id,
  as: Trigger = "div",
  className,
  touchPreview = false,
  content,
  enabled = true,
  delayDuration = 250,
  onOpenChange,
  children,
}: TooltipProps) {
  const triggerRef = useRef<HTMLElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const machine = useTooltipMachine({ enabled, delayDuration, onOpenChange });
  const position = useTooltipPosition({
    phase: machine.phase,
    triggerRef,
    tooltipRef,
  });
  const handlers = tooltipHandlers({ enabled, touchPreview, machine });

  const setTrigger = useCallback((element: HTMLElement | null) => {
    triggerRef.current = element;
  }, []);

  const shouldRenderTooltip = enabled && machine.phase !== "closed";
  const tooltipStyle: CSSProperties & { "--tooltip-arrow-left": string } = {
    left: position?.left ?? 0,
    top: position?.top ?? 0,
    "--tooltip-arrow-left": `${position?.arrowLeft ?? 8}px`,
  };

  return (
    <Trigger
      ref={setTrigger}
      className={className ? `${styles.trigger} ${className}` : styles.trigger}
      {...handlers}
    >
      {children}
      {shouldRenderTooltip &&
        createPortal(
          <div
            ref={tooltipRef}
            id={id}
            role="tooltip"
            aria-hidden={machine.phase === "closing"}
            className={styles.tooltip}
            data-side={position?.side ?? "top"}
            data-state={machine.phase}
            style={tooltipStyle}
          >
            <span className={styles.arrow} aria-hidden="true" />
            {content}
          </div>,
          document.body,
        )}
    </Trigger>
  );
}
