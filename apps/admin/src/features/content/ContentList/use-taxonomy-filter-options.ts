import { TaxonomyListSchema } from "@nextpress/shared/api-contracts";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";

export type TagOption = { id: string; slug: string; name: string };

export type TaxonomyFilterOptions = {
  TAG: TagOption[];
  CATEGORY: TagOption[];
};

const noOptions: TaxonomyFilterOptions = { TAG: [], CATEGORY: [] };

/** Reads every page of one taxonomy, so filters and bulk tagging see the complete list. */
async function loadTaxonomyType(type: "TAG" | "CATEGORY") {
  const first = TaxonomyListSchema.parse(
    await jsonFetcher<unknown>(`/api/admin/tags?type=${type}&limit=100`),
  );

  const pages = await Promise.all(
    Array.from({ length: Math.max(0, first.pages - 1) }, (_, index) =>
      jsonFetcher<unknown>(
        `/api/admin/tags?type=${type}&limit=100&page=${index + 2}`,
      ).then((response) => TaxonomyListSchema.parse(response)),
    ),
  );

  return [...first.items, ...pages.flatMap((page) => page.items)].map(
    ({ id, slug, name }) => ({ id, slug, name }),
  );
}

/** Loads tag and category options for the Posts list; other lists make no taxonomy request. */
export function useTaxonomyFilterOptions(enabled: boolean) {
  const { data = noOptions } = useSWR<TaxonomyFilterOptions>(
    enabled ? "/api/admin/tags?type=TAG&type=CATEGORY" : null,
    async () => {
      const [tags, categories] = await Promise.all([
        loadTaxonomyType("TAG"),
        loadTaxonomyType("CATEGORY"),
      ]);

      return { TAG: tags, CATEGORY: categories };
    },
  );

  return data;
}
