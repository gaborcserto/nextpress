import { useTranslations } from "@/lib/i18n/use-translations";

import { TagMultiSelect } from "../TagMultiSelect";
import { useTagsField } from "./use-tags-field";

import type { TagsFieldProps } from "./TagsField.types";

export default function TagsField({
  entityId,
  value,
  defaultValue,
  onChangeAction,
  loadOptionsAction,
  createTagAction,
  loadEntityTagsAction,
  updateEntityTagsAction,
  label: providedLabel,
  placeholder: providedPlaceholder,
  removeLabelKey,
  persist = true,
}: TagsFieldProps) {
  const translate = useTranslations();
  const label = providedLabel ?? translate("taxonomy.tags");
  const placeholder = providedPlaceholder ?? translate("taxonomy.addTag");
  const { tags, setTags, loadingInitial, saving, error } = useTagsField({
    entityId,
    value,
    defaultValue,
    onChangeAction,
    loadEntityTagsAction,
    updateEntityTagsAction,
    persist,
  });

  return (
    <div className="w-full space-y-1">
      <fieldset disabled={loadingInitial || saving}>
        <TagMultiSelect
          disabled={loadingInitial || saving}
          label={label}
          value={tags}
          onChangeAction={(next) => void setTags(next)}
          loadOptionsAction={loadOptionsAction}
          createTagAction={createTagAction}
          placeholder={placeholder}
          removeLabelKey={removeLabelKey}
        />
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-(--danger-text)">
          {translate(error)}
        </p>
      )}

      {loadingInitial && (
        <div className="text-xs text-(--text-muted)">
          {translate("taxonomy.loadingTags")}
        </div>
      )}

      {saving && !loadingInitial && (
        <div className="text-xs text-(--text-muted)">
          {translate("general.saving")}
        </div>
      )}
    </div>
  );
}
