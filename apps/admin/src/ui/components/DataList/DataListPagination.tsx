import { FaChevronLeft, FaChevronRight } from "react-icons/fa";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives/Buttons";

import type { ContentPagination } from "@/hooks/useContentList";

type GeneralText = ReturnType<typeof useTranslations<"general">>;

type DataListPaginationProps = {
  heading: string;
  pagination: ContentPagination;
};

// The status line: the page number while loading, otherwise the result range and total.
function paginationSummary(
  { page, metadata }: ContentPagination,
  translate: GeneralText,
  number: (value: number) => string,
) {
  if (!metadata) {
    return translate("pagination.page", { page: number(page) });
  }

  if (metadata.pages === 0) {
    return translate("pagination.empty");
  }

  const first = Math.min(
    (metadata.page - 1) * metadata.limit + 1,
    metadata.total,
  );
  const last = Math.min(metadata.page * metadata.limit, metadata.total);

  return translate("pagination.summary", {
    page: number(metadata.page),
    pages: number(metadata.pages),
    first: number(first),
    last: number(last),
    total: number(metadata.total),
  });
}

export default function DataListPagination({
  heading,
  pagination,
}: DataListPaginationProps) {
  const translate = useTranslations("general");
  const { number } = useFormatter();

  const { page, metadata, busy, hasNextPage, onPageAction } = pagination;
  const summary = paginationSummary(pagination, translate, number);

  return (
    <nav
      aria-label={translate("pagination.label", { heading })}
      className="flex min-w-0 flex-wrap items-center justify-between gap-3"
    >
      <p
        role={metadata ? "status" : undefined}
        className="min-w-0 break-words text-sm"
      >
        {summary}
      </p>
      <div className="flex flex-wrap gap-2">
        <AdminButton
          variant="outline"
          icon={FaChevronLeft}
          iconSize={12}
          className="min-h-11"
          disabled={busy || page <= 1}
          onClick={() => onPageAction(page - 1)}
        >
          {translate("actions.previous")}
        </AdminButton>
        <AdminButton
          variant="outline"
          className="min-h-11"
          disabled={busy || !hasNextPage}
          onClick={() => onPageAction(page + 1)}
        >
          {translate("actions.next")}
          <FaChevronRight size={12} aria-hidden="true" />
        </AdminButton>
      </div>
    </nav>
  );
}
