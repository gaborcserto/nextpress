import Link from "next/link";
import { usePathname } from "next/navigation";

import { useTranslations } from "@/lib/i18n/use-translations";

import { useBreadcrumbTitles } from "./use-breadcrumb-titles";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { DetailTitle } from "./Breadcrumbs.types";

type Translate = (key: AdminMessageKey) => string;

type BreadcrumbItem = {
  href: string;
  label: string;
  isLast: boolean;
};

function toLabel(
  segment: string,
  parent: string | undefined,
  translate: Translate,
) {
  if (parent === "pages" || parent === "posts") {
    const isNew = segment === "new" || segment === "create";

    return translate(
      isNew
        ? parent === "pages"
          ? "pages.createTitle"
          : "posts.createTitle"
        : parent === "pages"
          ? "pages.editTitle"
          : "posts.editTitle",
    );
  }

  switch (segment) {
    case "pages":
      return translate("general.navigation.pages");
    case "posts":
      return translate("general.navigation.posts");
    case "settings":
      return translate("general.navigation.settings");
    case "media":
      return translate("media.library");
    case "documents":
      return translate("media.documents");
    case "menus":
      return translate("general.navigation.menus");
    case "homepage":
      return translate("general.navigation.homepage");
    case "users":
      return translate("users.title");
    case "taxonomy":
      return translate("taxonomy.title");
    case "profile":
      return translate("general.navigation.profile");
    case "revisions":
      return translate("revisions.title");
    case "edit":
      return translate("users.editTitle");
  }

  return segment;
}

function breadcrumbItems({
  pathname,
  segments,
  translate,
  detailId,
  userId,
  detailTitle,
}: {
  pathname: string;
  segments: readonly string[];
  translate: Translate;
  detailId: string | null;
  userId: string | null;
  detailTitle: DetailTitle | null;
}): BreadcrumbItem[] {
  const items = segments.flatMap((seg, i) => {
    const href = "/" + segments.slice(0, i + 1).join("/");
    const isLast = i === segments.length - 1;
    const prev = segments[i - 1];

    if (pathname === "/admin/settings/menus" && seg === "settings") {
      return [];
    }

    // Default label from segment
    let label =
      seg === "admin"
        ? translate(
            isLast
              ? "general.navigation.dashboard"
              : "general.navigation.admin",
          )
        : toLabel(seg, prev, translate);

    // Override with loaded title when it matches the current detail id
    if (detailId && seg === detailId && detailTitle?.id === seg) {
      label = detailTitle.title;
    }

    if (userId && seg === userId) {
      label =
        detailTitle?.id === userId
          ? detailTitle.title
          : translate("users.unnamedAccount");
    }

    return [{ href, label, isLast }];
  });

  if (segments.length === 1 && segments[0] === "admin") {
    items.unshift({
      href: "/admin",
      label: translate("general.navigation.admin"),
      isLast: false,
    });
  }

  return items;
}

export default function Breadcrumbs() {
  const translate = useTranslations();

  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  const last = segments[segments.length - 1];
  const secondLast = segments[segments.length - 2];

  // Detect detail pages: /admin/pages/:id or /admin/posts/:id
  const isDetail =
    (secondLast === "pages" || secondLast === "posts") &&
    last !== "new" &&
    last !== "create";

  const detailId = isDetail ? last : null;
  const isPostDetail = isDetail && secondLast === "posts";
  const userId =
    segments.length === 4 && segments[1] === "users" && last === "edit"
      ? segments[2]
      : null;

  const detailTitle = useBreadcrumbTitles({ detailId, isPostDetail, userId });
  const items = breadcrumbItems({
    pathname,
    segments,
    translate,
    detailId,
    userId,
    detailTitle,
  });

  return (
    <nav
      aria-label={translate("general.breadcrumb")}
      className="admin-breadcrumbs"
    >
      <ol>
        {items.length === 0 ? (
          <li>
            <Link href="/admin">
              {translate("general.navigation.dashboard")}
            </Link>
          </li>
        ) : (
          items.map(({ href, label, isLast }) => (
            <li key={`${href}-${label}`}>
              {isLast ? (
                <span aria-current="page" title={label}>
                  {label}
                </span>
              ) : (
                <Link href={href}>{label}</Link>
              )}
            </li>
          ))
        )}
      </ol>
    </nav>
  );
}
