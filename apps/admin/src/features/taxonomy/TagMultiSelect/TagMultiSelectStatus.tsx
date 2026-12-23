import { useTranslations } from "@/lib/i18n/use-translations";

import type { useTagMultiSelect } from "./use-tag-multi-select";

type Combobox = ReturnType<typeof useTagMultiSelect>;

/** Search progress, the "no matches" hint, and the create or search failure, in the order the field shows them. */
export function TagMultiSelectStatus({
  combobox,
  disabled,
}: {
  combobox: Combobox;
  disabled: boolean | undefined;
}) {
  const translate = useTranslations();
  const { open, loading, searchError, trimmedQuery, optionCount, creation } =
    combobox;
  const error = creation.createError ?? searchError;
  const creating = creation.creating;

  return (
    <>
      {open &&
        !disabled &&
        (loading ||
          creating ||
          (!!trimmedQuery && optionCount === 0 && !searchError)) && (
          <p role="status" className="text-sm text-(--text-muted)">
            {translate(
              creating
                ? "general.saving"
                : loading
                  ? "taxonomy.searching"
                  : "taxonomy.noTagMatches",
            )}
          </p>
        )}

      {error && (
        <p role="alert" className="text-sm text-(--danger-text)">
          {translate(error)}
        </p>
      )}
    </>
  );
}
