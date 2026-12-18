"use client";

import { ContentListSchema } from "@nextpress/shared/api-contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { FaPlus, FaSearch } from "react-icons/fa";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { useModalDialog } from "@/ui/hooks/useModalDialog";

import styles from "./CommandPalette.module.css";
import {
  administrationItems,
  editorialNavigationItems,
} from "../Sidebar/Sidebar.navigation";

import type { KeyboardEvent } from "react";
import type { IconType } from "react-icons";

import type { AdminMessageKey } from "@/lib/i18n/messages";

type PaletteCommand = {
  href: string;
  label: string;
  Icon: IconType;
};

type ContentMatch = {
  href: string;
  label: string;
  typeLabel: string;
};

async function fetchContentItems(url: string) {
  return ContentListSchema.parse(await jsonFetcher<unknown>(url)).items;
}

export function CommandPalette({ role }: { role: string | null | undefined }) {
  const translate = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const dialogRef = useModalDialog(open);
  const titleId = useId();
  const inputId = useId();
  const resultsId = useId();

  useEffect(() => {
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if (
        event.key.toLowerCase() !== "k" ||
        !(event.ctrlKey || event.metaKey)
      ) {
        return;
      }

      event.preventDefault();
      setQuery("");
      setOpen(true);
    }

    window.addEventListener("keydown", handleShortcut);

    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const commands = paletteCommands(role, translate);
  const normalizedQuery = query.trim().toLowerCase();
  const matches = commands.filter(({ label }) =>
    label.toLowerCase().includes(normalizedQuery),
  );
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
  const contentMatches: ContentMatch[] = [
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

  function openPalette() {
    setQuery("");
    setOpen(true);
  }

  function closePalette() {
    setOpen(false);
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const first = matches[0]?.href ?? contentMatches[0]?.href;

    if (event.key !== "Enter" || !first) {
      return;
    }

    event.preventDefault();
    closePalette();
    router.push(first);
  }

  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={openPalette}
      >
        <FaSearch aria-hidden="true" className={styles.triggerIcon} />
        <span className={styles.triggerLabel}>
          {translate("general.searchOrJump")}
        </span>
        <kbd className={styles.shortcut} aria-hidden="true">
          Ctrl K
        </kbd>
      </button>
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          closePalette();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closePalette();
          }
        }}
      >
        <div className={styles.panel}>
          <h2 id={titleId} className="sr-only">
            {translate("general.searchOrJumpLabel")}
          </h2>
          <label htmlFor={inputId} className="sr-only">
            {translate("general.searchOrJumpPlaceholder")}
          </label>
          <input
            id={inputId}
            type="search"
            autoComplete="off"
            className={`input ${styles.input}`}
            placeholder={translate("general.searchOrJumpPlaceholder")}
            aria-controls={resultsId}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleSearchKeyDown}
          />
          <div id={resultsId} className={styles.results}>
            <ul aria-label={translate("general.searchOrJumpResults")}>
              {matches.map(({ href, label, Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className={styles.result}
                    onClick={closePalette}
                  >
                    <Icon aria-hidden="true" className={styles.resultIcon} />
                    <span>{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {contentMatches.length > 0 && (
              <>
                <p className={styles.groupLabel}>
                  {translate("general.searchOrJumpContent")}
                </p>
                <ul>
                  {contentMatches.map(({ href, label, typeLabel }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        className={styles.result}
                        onClick={closePalette}
                      >
                        <FaSearch
                          aria-hidden="true"
                          className={styles.resultIcon}
                        />
                        <span>
                          {label}{" "}
                          <small className={styles.resultType}>
                            {typeLabel}
                          </small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          {matches.length === 0 && contentMatches.length === 0 && (
            <p role="status" className={styles.empty}>
              {translate("general.searchOrJumpNoResults")}
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}

function paletteCommands(
  role: string | null | undefined,
  translate: (key: AdminMessageKey) => string,
): PaletteCommand[] {
  const navigation = [
    ...editorialNavigationItems(role),
    ...(role === "ADMIN" ? administrationItems : []),
  ].map(({ href, label, icon }) => ({
    href,
    label: translate(label),
    Icon: icon,
  }));

  if (!role || role === "SUBSCRIBER") {
    return navigation;
  }

  return [
    ...navigation,
    {
      href: "/admin/posts/new",
      label: translate("dashboard.createPost"),
      Icon: FaPlus,
    },
    {
      href: "/admin/pages/new",
      label: translate("dashboard.createPage"),
      Icon: FaPlus,
    },
  ];
}
