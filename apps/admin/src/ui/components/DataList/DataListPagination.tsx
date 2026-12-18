import { FaChevronLeft, FaChevronRight } from "react-icons/fa";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives/Buttons";

import type { ContentPagination } from "@/hooks/useContentList";

type DataListPaginationProps = {
  heading: string;
  pagination: ContentPagination;
};

export default function DataListPagination({
  heading,
  pagination,
}: DataListPaginationProps) {
  const translate = useTranslations("general");
  const { number } = useFormatter();

  const { page, metadata, busy, hasNextPage, onPageAction } = pagination;
  let summary = translate("pagination.page", { page: number(page) });

  if (metadata) {
    if (metadata.pages === 0) {
      summary = translate("pagination.empty");
    } else {
      const first = Math.min(
        (metadata.page - 1) * metadata.limit + 1,
        metadata.total,
      );
      const last = Math.min(metadata.page * metadata.limit, metadata.total);
      summary = translate("pagination.summary", {
        page: number(metadata.page),
        pages: number(metadata.pages),
        first: number(first),
        last: number(last),
        total: number(metadata.total),
      });
    }
  }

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
