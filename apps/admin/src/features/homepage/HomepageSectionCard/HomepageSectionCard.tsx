import { useId, useState } from "react";
import { FiChevronDown } from "react-icons/fi";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton, Toggle } from "@/ui/primitives";

import styles from "./HomepageSectionCard.module.css";

import type { ReactNode } from "react";

export type HomepageSectionCardProps = {
  title: string;
  /** Configuration summary, such as the selection mode and the number of items. */
  summary: string;
  /** Template note, shown when the section is not used by the public template in use. */
  note?: string;
  enabled: boolean;
  /** The switch is unavailable while the public template is unknown. */
  switchDisabled: boolean;
  disabled: boolean;
  /** The drag handle of the enclosing sortable row, shown at the left of the header. */
  handle: ReactNode;
  onToggle: (enabled: boolean) => void;
  children: ReactNode;
};

/**
 * One optional section of the Homepage: its switch and summary are always visible; its settings
 * expand below. The settings stay mounted while collapsed, so an edit is never lost by collapsing.
 * The drag handle is the only way to reorder a card, so the switch and settings never start a drag.
 */
export function HomepageSectionCard({
  title,
  summary,
  note,
  enabled,
  switchDisabled,
  disabled,
  handle,
  onToggle,
  children,
}: HomepageSectionCardProps) {
  const translate = useTranslations();
  const titleId = useId();
  const settingsId = useId();
  const [expanded, setExpanded] = useState(false);
  const stateLabel = translate(
    enabled ? "homepage.state.on" : "homepage.state.off",
  );

  return (
    <section aria-labelledby={titleId} className="admin-surface">
      <header className={styles.header}>
        <div className={styles.lead}>
          {handle}
          <div className={styles.heading}>
            <h3 id={titleId} className={styles.title}>
              {title}
            </h3>
            <p className={styles.summary}>{summary}</p>
            {note ? <p className={styles.note}>{note}</p> : null}
          </div>
        </div>
        <div className={styles.controls}>
          <Toggle
            aria-label={translate("homepage.section.toggle", {
              section: title,
            })}
            checked={enabled}
            disabled={disabled || switchDisabled}
            inlineLabel={stateLabel}
            onChangeAction={onToggle}
          />
          <AdminButton
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={expanded}
            aria-controls={settingsId}
            aria-label={translate("homepage.section.settingsFor", {
              section: title,
            })}
            icon={FiChevronDown}
            iconSize={14}
            onClick={() => setExpanded((open) => !open)}
          >
            {translate("homepage.section.settings")}
          </AdminButton>
        </div>
      </header>
      <div id={settingsId} hidden={!expanded} className={styles.settings}>
        {children}
      </div>
    </section>
  );
}
