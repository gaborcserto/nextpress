"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { DetailTitle } from "./Breadcrumbs.types";

function toLabel(
  segment: string,
  parent: string | undefined,
  translate: (key: AdminMessageKey) => string,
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

export default function Breadcrumbs() {
  const translate = useTranslations();

  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  const [detailTitle, setDetailTitle] = useState<DetailTitle | null>(null);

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

  useEffect(() => {
    if (!userId) {
      return;
    }

    const controller = new AbortController();
    fetch("/api/admin/users", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: unknown) => {
        if (!Array.isArray(data)) {
          return;
        }

        const user = data.find(
          (entry) => entry?.id === decodeURIComponent(userId),
        );
        const title = user?.name || user?.email;

        if (typeof title === "string") {
          setDetailTitle({ id: userId, title });
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [userId]);

  // Fetch title for the current detail item
  useEffect(() => {
    if (!detailId) {
      return;
    }

    const controller = new AbortController();
    const basePath = isPostDetail ? "/api/post" : "/api/pages";

    fetch(`${basePath}/${detailId}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const title = data?.item?.title ?? data?.title;

        if (typeof title === "string") {
          setDetailTitle({ id: detailId, title });
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [detailId, isPostDetail]);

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

  if (items.length === 0) {
    return (
      <nav
        aria-label={translate("general.breadcrumb")}
        className="admin-breadcrumbs"
      >
        <ol>
          <li>
            <Link href="/admin">
              {translate("general.navigation.dashboard")}
            </Link>
          </li>
        </ol>
      </nav>
    );
  }

  return (
    <nav
      aria-label={translate("general.breadcrumb")}
      className="admin-breadcrumbs"
    >
      <ol>
        {items.map(({ href, label, isLast }) => (
          <li key={`${href}-${label}`}>
            {isLast ? (
              <span aria-current="page" title={label}>
                {label}
              </span>
            ) : (
              <Link href={href}>{label}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
