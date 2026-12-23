import { MediaThumbnail } from "@/features/media/MediaThumbnail";
import { useTranslations } from "@/lib/i18n/use-translations";
import { SelectionOption } from "@/ui/components/SelectionOption";
import { Badge } from "@/ui/primitives/Badge";

import styles from "./HomepageSelector.module.css";
import { contentTypeKey, pickerKeys } from "./selector-model";

import type {
  ContentTypeFilter,
  SelectorKind,
  SelectorOption,
} from "./selector-model";
import type { SelectorSelectedProps } from "./SelectorSelectedColumn";
import type { SelectorSearchState } from "./use-homepage-selector";

type SelectorResultListProps = SelectorSelectedProps & {
  typeFilter: ContentTypeFilter;
  search: SelectorSearchState;
};

/** Results of the current search, with per-option selection and the search status message. */
export function SelectorResultList({
  kind,
  label,
  ids,
  max,
  disabled,
  typeFilter,
  search,
  selection,
}: SelectorResultListProps) {
  const translate = useTranslations();
  const pickedIds = new Set(selection.picked.map(({ id }) => id));
  const remaining = max - ids.length;
  const options = visibleOptions(search.results, kind, typeFilter);

  return (
    <div className={styles.optionList} aria-busy={search.searching}>
      <SelectorResultStatus
        search={search}
        emptyLabel={translate(pickerKeys[kind].empty)}
      />
      <ul
        aria-label={translate("homepage.picker.results", { group: label })}
        className="grid gap-1"
      >
        {options.map((option) => {
          const isSelected = ids.includes(option.id);
          const isPicked = pickedIds.has(option.id);
          const blocked = !isPicked && remaining - selection.picked.length <= 0;

          return (
            <li key={option.id}>
              <SelectorResultOption
                kind={kind}
                option={option}
                isSelected={isSelected}
                isPicked={isPicked}
                disabled={disabled || isSelected || blocked}
                onToggle={(checked) => selection.togglePick(option, checked)}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function visibleOptions(
  results: readonly SelectorOption[],
  kind: SelectorKind,
  typeFilter: ContentTypeFilter,
) {
  return results.filter(
    (option) =>
      kind !== "content" ||
      typeFilter === "ALL" ||
      (typeFilter === "POST"
        ? option.contentType === "POST"
        : option.contentType !== "POST"),
  );
}

function SelectorResultStatus({
  search,
  emptyLabel,
}: {
  search: SelectorSearchState;
  emptyLabel: string;
}) {
  const translate = useTranslations();

  if (search.searchError) {
    return (
      <p role="alert" className="text-sm">
        {translate("homepage.picker.searchError")}
      </p>
    );
  }

  if (search.results.length > 0) {
    return null;
  }

  if (search.searching) {
    return (
      <p className="text-sm text-(--text-muted)" role="status">
        {translate("homepage.picker.searching")}
      </p>
    );
  }

  return <p className="text-sm text-(--text-muted)">{emptyLabel}</p>;
}

function SelectorResultOption({
  kind,
  option,
  isSelected,
  isPicked,
  disabled,
  onToggle,
}: {
  kind: SelectorKind;
  option: SelectorOption;
  isSelected: boolean;
  isPicked: boolean;
  disabled: boolean;
  onToggle: (checked: boolean) => void;
}) {
  const translate = useTranslations();

  return (
    <SelectionOption
      id={`homepage-option-${kind}-${option.id}`}
      title={option.label}
      checked={isSelected || isPicked}
      disabled={disabled}
      leading={
        option.cover ? (
          <span className="w-12 shrink-0">
            <MediaThumbnail asset={option.cover} />
          </span>
        ) : null
      }
      meta={
        option.contentType || option.detail ? (
          <SelectorOptionMeta option={option} />
        ) : undefined
      }
      trailing={
        isSelected ? (
          <Badge>{translate("homepage.picker.selectedBadge")}</Badge>
        ) : null
      }
      onCheckedChange={onToggle}
    />
  );
}

function SelectorOptionMeta({ option }: { option: SelectorOption }) {
  const translate = useTranslations();

  return (
    <span className="grid gap-0.5">
      {option.contentType ? (
        <span className="admin-badge admin-badge-info w-fit">
          {translate(contentTypeKey[option.contentType])}
        </span>
      ) : null}
      {option.detail ? (
        <span className="truncate text-xs text-(--text-muted)">
          {option.detail}
        </span>
      ) : null}
    </span>
  );
}
