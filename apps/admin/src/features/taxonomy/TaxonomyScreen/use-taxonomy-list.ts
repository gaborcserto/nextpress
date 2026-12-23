import { TaxonomyListSchema } from "@nextpress/shared/api-contracts";

import { useContentList } from "@/hooks/useContentList";
import { jsonFetcher } from "@/lib/api/client";
import { useSegmentIndicator } from "@/ui/primitives/SegmentedControl/useSegmentIndicator";

import { taxonomyCopy } from "./taxonomy-copy";

import type { TaxonomyTranslate } from "./TaxonomyScreen.types";

async function fetchTaxonomyList(url: string) {
  return TaxonomyListSchema.parse(await jsonFetcher<unknown>(url));
}

// The tag or category list: query state, sort, paging and the labels for the active type.
export function useTaxonomyList(translate: TaxonomyTranslate) {
  const { items, query, pagination, mutate, isLoading, error } = useContentList(
    "/api/admin/tags",
    {
      fetcher: fetchTaxonomyList,
      shouldRetryOnError: () => false,
      filterKeys: ["type", "q", "sort", "direction", "usage"],
      defaults: { type: "TAG" },
    },
  );
  const isCategory = query.values.get("type") === "CATEGORY";
  const copy = taxonomyCopy(isCategory);
  const heading = translate(copy.heading);
  const segmentsRef = useSegmentIndicator(isCategory ? "CATEGORY" : "TAG");
  const itemLabel: "category" | "tag" = isCategory ? "category" : "tag";

  return {
    items,
    query,
    pagination,
    mutate,
    loading: isLoading,
    loadError: error,
    isCategory,
    copy,
    heading,
    listLabel: heading.toLowerCase(),
    itemLabel,
    createLabel: translate(copy.create),
    searching: Boolean(query.values.get("q")?.trim()),
    sortColumn: query.values.get("sort") ?? "name",
    sortDirection: query.values.get("direction") ?? "asc",
    segmentsRef,
    fields: [
      {
        name: "q",
        label: translate("general.search"),
        placeholder: translate("taxonomy.nameOrSlug"),
      },
      {
        name: "usage",
        label: translate("taxonomy.filterUsage"),
        options: [
          { value: "", label: translate("taxonomy.usageAll") },
          { value: "unused", label: translate("taxonomy.usageUnused") },
        ],
      },
    ],
  };
}

export type TaxonomyList = ReturnType<typeof useTaxonomyList>;
