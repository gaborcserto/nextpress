import {
  readRichContent,
  richContentText,
  textDocument,
} from "@nextpress/shared/content";
import { useId } from "react";

import { slateToString } from "@/features/content/editor/editor";
import { useTranslations } from "@/lib/i18n/use-translations";

import type { Descendant } from "slate";

const maxSearchDescriptionLength = 500;

export type HomepageSearchDescriptionProps = {
  value: Descendant[];
  onChangeAction: (next: Descendant[]) => void;
};

/**
 * The public Homepage uses this text as its search description. It is stored as plain-text rich
 * content, the same shape the public site already reads for every page excerpt.
 */
export function HomepageSearchDescription({
  value,
  onChangeAction,
}: HomepageSearchDescriptionProps) {
  const translate = useTranslations();
  const id = useId();
  const hintId = `${id}-hint`;
  const text = richContentText(readRichContent(slateToString(value)));

  return (
    <div>
      <label htmlFor={id} className="label">
        <span className="label-text text-sm">
          {translate("homepage.details.searchDescription")}
        </span>
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={maxSearchDescriptionLength}
        className="textarea w-full"
        value={text}
        aria-describedby={hintId}
        onChange={(event) =>
          onChangeAction(textDocument(event.target.value).blocks)
        }
      />
      <p id={hintId} className="text-sm text-(--text-muted)">
        {translate("homepage.details.searchDescriptionHint")}
      </p>
    </div>
  );
}
