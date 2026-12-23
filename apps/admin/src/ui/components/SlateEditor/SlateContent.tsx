import { Editable } from "slate-react";

import { useTranslations } from "@/lib/i18n/use-translations";

import { renderSlateElement, renderSlateLeaf } from "./slate-render";
import styles from "./SlateEditor.module.css";

/** The editable document surface with the block and leaf renderers. */
export function SlateContent({
  readOnly,
  label,
  compact,
}: {
  readOnly: boolean;
  label: string;
  compact: boolean;
}) {
  const translate = useTranslations();

  return (
    <Editable
      readOnly={readOnly}
      aria-label={label}
      placeholder={translate("editor.placeholder")}
      renderElement={renderSlateElement}
      renderLeaf={renderSlateLeaf}
      className={`${styles.content} ${compact ? styles.compact : ""} p-4 focus-visible:outline-2 focus-visible:outline-(--focus-color)`}
      style={{
        minHeight: compact ? "5rem" : "clamp(13rem, 34dvh, 24rem)",
      }}
    />
  );
}
