import { pluralCategory } from "@nextpress/shared/i18n";

import { useAdminLocale } from "@/lib/i18n/admin-locale";
import { useTranslations } from "@/lib/i18n/use-translations";

import { TagMultiSelectChip } from "./TagMultiSelectChip";

import type { TagRemoveLabelKey, TagValue } from "./TagMultiSelect.types";

/** The selected tags as removable chips, with a polite summary for screen readers. */
export function TagMultiSelectTags({
  tags,
  disabled,
  onRemoveAction,
  removeLabelKey,
}: {
  tags: TagValue[];
  disabled: boolean;
  onRemoveAction: (tag: TagValue) => void;
  removeLabelKey: TagRemoveLabelKey;
}) {
  const translate = useTranslations();
  const locale = useAdminLocale();

  return (
    <>
      {tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <TagMultiSelectChip
              key={`${tag.id ?? "new"}-${tag.slug}`}
              tag={tag}
              disabled={disabled}
              onRemoveAction={onRemoveAction}
              removeLabelKey={removeLabelKey}
            />
          ))}
        </div>
      )}

      <div className="sr-only" aria-live="polite">
        {translate(
          pluralCategory(locale, tags.length) === "one"
            ? "taxonomy.selectedOne"
            : "taxonomy.selectedOther",
          { count: tags.length },
        )}
      </div>
    </>
  );
}
