import { publicationLabels } from "../publication/publication-status";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type {
  TaxonomyFilterOptions,
  TagOption,
} from "./use-taxonomy-filter-options";

type Translate = (
  key: AdminMessageKey,
  values?: Readonly<Record<string, string | number>>,
) => string;

type FilterField = {
  name: string;
  label: string;
  placeholder?: string;
  options?: { value: string; label: string }[];
};

function toFilterOptions(tags: TagOption[]) {
  return tags.map(({ slug, name }) => ({ value: slug, label: name }));
}

/** Search, status and either the page-type filter or the tag and category filters for the list. */
export function contentListFilterFields({
  translate,
  pageTypes,
  taxonomy,
}: {
  translate: Translate;
  pageTypes?: Record<string, string>;
  taxonomy: TaxonomyFilterOptions;
}): FilterField[] {
  return [
    {
      name: "q",
      label: translate("general.search"),
      placeholder: translate("content.searchPlaceholder"),
    },
    {
      name: "status",
      label: translate("general.status"),
      options: [
        { value: "", label: translate("content.allStatuses") },
        ...Object.entries(publicationLabels).map(([value, label]) => ({
          value,
          label: translate(label),
        })),
      ],
    },
    ...(pageTypes
      ? [pageTypeField(translate, pageTypes)]
      : taxonomyFields(translate, taxonomy)),
  ];
}

function pageTypeField(
  translate: Translate,
  pageTypes: Record<string, string>,
): FilterField {
  return {
    name: "pageType",
    label: translate("pages.type"),
    options: [
      { value: "", label: translate("content.allPageTypes") },
      ...Object.entries(pageTypes).map(([value, label]) => ({ value, label })),
    ],
  };
}

function taxonomyFields(
  translate: Translate,
  taxonomy: TaxonomyFilterOptions,
): FilterField[] {
  return [
    {
      name: "tag",
      label: translate("taxonomy.tag"),
      options: [
        { value: "", label: translate("content.anyTag") },
        ...toFilterOptions(taxonomy.TAG),
      ],
    },
    {
      name: "category",
      label: translate("taxonomy.category"),
      options: [
        { value: "", label: translate("content.anyCategory") },
        ...toFilterOptions(taxonomy.CATEGORY),
      ],
    },
  ];
}
