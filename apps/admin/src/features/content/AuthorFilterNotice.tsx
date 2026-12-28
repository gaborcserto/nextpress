"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { useTranslations } from "@/lib/i18n/use-translations";

// Shown when a list was opened from an author's profile, so the filter is visible and easy to clear.
export function AuthorFilterNotice() {
  const translate = useTranslations();
  const pathname = usePathname();
  const params = useSearchParams();
  const authorId = params.get("authorId");

  if (!authorId) {
    return null;
  }

  const remaining = new URLSearchParams(params);
  remaining.delete("authorId");
  remaining.delete("page");
  const query = remaining.toString();

  return (
    <p className="text-sm text-(--text-muted)" role="note">
      {translate("profile.filteredByAuthor")}{" "}
      <Link
        href={query ? `${pathname}?${query}` : pathname}
        className="font-medium text-(--text-primary) underline"
      >
        {translate("profile.showAllAuthors")}
      </Link>
    </p>
  );
}
