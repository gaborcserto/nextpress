import { ContentListSchema } from "@nextpress/shared/api-contracts";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";

export type ContentMatch = {
  href: string;
  label: string;
  typeLabel: string;
};

async function fetchContentItems(url: string) {
  return ContentListSchema.parse(await jsonFetcher<unknown>(url)).items;
}

/** Pages and posts whose titles match the query. Editorial roles only; the list endpoints enforce the same scope. */
export function useContentMatches({
  open,
  query,
  role,
}: {
  open: boolean;
  query: string;
  role: string | null | undefined;
}): ContentMatch[] {
  const translate = useTranslations();
  // Content search needs a real term and an editorial role; the list endpoints enforce the same scope.
  const searchTerm = query.trim();
  const canSearchContent =
    open && searchTerm.length >= 2 && Boolean(role) && role !== "SUBSCRIBER";
  const contentParams = new URLSearchParams({ q: searchTerm, limit: "5" });
  const { data: posts = [] } = useSWR(
    canSearchContent ? `/api/post?${contentParams}` : null,
    fetchContentItems,
    { shouldRetryOnError: false },
  );
  const { data: pages = [] } = useSWR(
    canSearchContent ? `/api/pages?${contentParams}` : null,
    fetchContentItems,
    { shouldRetryOnError: false },
  );

  return [
    ...posts.map(({ id, title }) => ({
      href: `/admin/posts/${id}`,
      label: title,
      typeLabel: translate("dashboard.post"),
    })),
    ...pages.map(({ id, title }) => ({
      href: `/admin/pages/${id}`,
      label: title,
      typeLabel: translate("dashboard.page"),
    })),
  ];
}
