import { DataListSurface } from "@/ui/components/DataList";
import ListFilters from "@/ui/components/DataList/ListFilters";

import { taxonomyType } from "./taxonomy-copy";
import { TaxonomyListBody } from "./TaxonomyListBody";
import styles from "./TaxonomyScreen.module.css";
import { TaxonomyTypeTabs } from "./TaxonomyTypeTabs";

import type {
  TagUsageRow,
  TaxonomyTextTranslate,
  TaxonomyTranslate,
} from "./TaxonomyScreen.types";
import type { TaxonomyList } from "./use-taxonomy-list";
import type { TaxonomySelection } from "./use-taxonomy-selection";

type TaxonomyListSurfaceProps = {
  list: TaxonomyList;
  selection: TaxonomySelection;
  reload: () => void;
  deletingId: string | null;
  onEdit: (tag: TagUsageRow) => void;
  onDelete: (tag: TagUsageRow) => void;
  translate: TaxonomyTranslate;
  taxonomyText: TaxonomyTextTranslate;
};

// The filter toolbar with the type switch, above the loading, error or table state.
export function TaxonomyListSurface(props: TaxonomyListSurfaceProps) {
  const { list, translate } = props;

  return (
    <div>
      <div
        className={`${styles.listSurface} shadow-(--shadow-rail) rounded-(--radius-surface)}`}
      >
        <DataListSurface reserveSpace>
          <ListFilters
            query={list.query}
            fields={list.fields}
            searchWidth="responsive"
          >
            <TaxonomyTypeTabs
              isCategory={list.isCategory}
              values={list.query.values}
              segmentsRef={list.segmentsRef}
              translate={translate}
            />
            <input
              type="hidden"
              name="type"
              value={taxonomyType(list.isCategory)}
            />
          </ListFilters>
          <TaxonomyListBody {...props} />
        </DataListSurface>
      </div>
    </div>
  );
}
