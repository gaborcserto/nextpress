"use client";

import { useId, useState, type ReactNode } from "react";

import { StatusPill } from "@/features/content/publication/StatusPill";
import { useTranslations } from "@/lib/i18n/use-translations";
import { useTextOverflow } from "@/ui/components/TruncatedText/useTextOverflow";
import { Tooltip } from "@/ui/primitives";

import styles from "./SelectionOption.module.css";

import type { PublicationState } from "@/features/content/publication/publication-status";

type SelectionOptionProps = {
  id: string;
  title: string;
  checked: boolean;
  disabled?: boolean;
  status?: PublicationState;
  systemPage?: boolean;
  /** Thumbnail or other visual shown before the title. */
  leading?: ReactNode;
  /** Secondary metadata shown under the title. */
  meta?: ReactNode;
  /** Badges shown after the title. */
  trailing?: ReactNode;
  onCheckedChange: (checked: boolean) => void;
};

/**
 * One checkbox row of a picker, shared by Menus and the Home page selectors. The full title appears in a
 * tooltip when it is truncated; the same row styling keeps both editors consistent.
 */
export function SelectionOption({
  id,
  title,
  checked,
  disabled = false,
  status,
  systemPage = false,
  leading,
  meta,
  trailing,
  onCheckedChange,
}: SelectionOptionProps) {
  const translate = useTranslations();

  const { ref: titleRef, truncated } = useTextOverflow(title);
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);
  const tooltipId = `selection-option-title-tooltip-${id}`;
  // The checkbox is named by its title, system-page badge and status, never by secondary metadata.
  const titleId = useId();
  const badgeId = useId();
  const statusId = useId();
  const labelledBy = [titleId, systemPage && badgeId, status && statusId]
    .filter(Boolean)
    .join(" ");

  return (
    <Tooltip
      id={tooltipId}
      content={title}
      enabled={truncated}
      touchPreview
      onOpenChange={setIsTooltipOpen}
    >
      <label
        className={`${styles.option} flex min-h-10 min-w-0 cursor-pointer items-center gap-2 py-1.5 text-sm leading-5 ${disabled ? "opacity-60" : ""}`}
      >
        <input
          type="checkbox"
          className="checkbox checkbox-sm shrink-0"
          checked={checked}
          disabled={disabled}
          aria-labelledby={labelledBy}
          aria-describedby={isTooltipOpen ? tooltipId : undefined}
          onChange={(event) => onCheckedChange(event.target.checked)}
        />
        {leading}
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span id={titleId} ref={titleRef} className="admin-ellipsis">
            {title}
          </span>
          {meta}
        </span>
        {systemPage && (
          <span id={badgeId} className="admin-badge admin-badge-info shrink-0">
            {translate("content.systemPage")}
          </span>
        )}
        {status && (
          <span id={statusId} className="shrink-0">
            <StatusPill status={status} />
          </span>
        )}
        {trailing && <span className="shrink-0">{trailing}</span>}
      </label>
    </Tooltip>
  );
}
