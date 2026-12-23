import { MediaThumbnail } from "@/features/media/MediaThumbnail";
import { useTranslations } from "@/lib/i18n/use-translations";
import { SortableRemoveButton, SortableRow } from "@/ui/components/Sortable";
import sortableStyles from "@/ui/components/Sortable/Sortable.module.css";
import { Badge } from "@/ui/primitives/Badge";

import styles from "./HomepageSelector.module.css";
import { contentTypeKey, rowStatus } from "./selector-model";

import type { SelectorOption } from "./selector-model";
import type { HomepageSelection } from "./use-homepage-selector";

type SelectorSelectedRowProps = {
  id: string;
  index: number;
  count: number;
  disabled: boolean;
  selection: HomepageSelection;
};

export function SelectorSelectedRow({
  id,
  index,
  count,
  disabled,
  selection,
}: SelectorSelectedRowProps) {
  const translate = useTranslations();
  const option = selection.selectedById.get(id);
  const title = selection.labelFor(id);
  const dragging = selection.sortable.drag?.id === id;

  return (
    <SortableRow
      id={id}
      status={rowStatus(option)}
      dragging={dragging}
      className={styles.row}
      headerClassName={styles.header}
      handleProps={selection.sortable.getHandleProps(id)}
      handleLabel={translate("homepage.selection.dragNamed", {
        label: title,
      })}
      handleTitle={translate("homepage.selection.dragHint")}
      handleDisabled={disabled || count < 2}
      remove={
        <SortableRemoveButton
          label={translate("homepage.selection.removeNamed", {
            label: title,
          })}
          onRemove={() => selection.remove(id)}
        />
      }
    >
      <SelectorRowBody option={option} title={title} position={index + 1} />
    </SortableRow>
  );
}

function SelectorRowBody({
  option,
  title,
  position,
}: {
  option: SelectorOption | undefined;
  title: string;
  position: number;
}) {
  const translate = useTranslations();

  return (
    <>
      {option?.cover ? (
        <span className="w-12 shrink-0">
          <MediaThumbnail asset={option.cover} />
        </span>
      ) : null}
      <span className={styles.rowBody}>
        <span className={`${sortableStyles.title} ${styles.rowTitle}`}>
          <span className="text-(--text-muted)">
            {translate("homepage.selection.position", { position })}
            {" · "}
          </span>
          {title}
        </span>
        {option?.available === false ? (
          <Badge>{translate("homepage.selection.unavailable")}</Badge>
        ) : option?.detail ? (
          <span className="truncate text-xs text-(--text-muted)">
            {option.detail}
          </span>
        ) : null}
      </span>
      {option?.available !== false && option?.contentType ? (
        <span className={styles.rowKind}>
          {translate(contentTypeKey[option.contentType])}
        </span>
      ) : null}
    </>
  );
}
