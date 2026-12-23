"use client";

import { useRef, useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton, Select } from "@/ui/primitives";

import { HierarchyFields } from "./HierarchyFields";
import { lineageLabel, type HierarchyPage } from "./page-hierarchy";
import { usePageHierarchyLoad } from "./use-page-hierarchy-load";

import type { AdminTranslate } from "@/lib/i18n/messages";

type Hierarchy = ReturnType<typeof usePageHierarchyLoad>;

// A collapsible panel that loads the page tree on first open and edits one page's place in it.
export function PageHierarchy({
  id,
  pendingSlug,
}: {
  id?: string;
  pendingSlug?: string;
}) {
  const translate = useTranslations();
  const hierarchy = usePageHierarchyLoad();
  const summary = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState(id ?? "");

  const retry = () => {
    summary.current?.focus();
    hierarchy.retry();
  };

  return (
    <details
      className="admin-surface admin-hierarchy-panel"
      onToggle={(event) => {
        if (event.currentTarget.open && !hierarchy.attempt) {
          hierarchy.setAttempt(1);
        }
      }}
    >
      <summary ref={summary} className="admin-hierarchy-heading">
        {translate("pages.pageHierarchy")}
      </summary>
      <div className="admin-hierarchy-content">
        <HierarchyStatus
          hierarchy={hierarchy}
          onRetry={retry}
          translate={translate}
        />
        <HierarchyEditor
          hierarchy={hierarchy}
          id={id}
          pendingSlug={pendingSlug}
          selected={selected}
          onSelect={setSelected}
          translate={translate}
        />
      </div>
    </details>
  );
}

// The page picker (when no page is fixed by the route) and the form for the chosen page.
function HierarchyEditor({
  hierarchy,
  id,
  pendingSlug,
  selected,
  onSelect,
  translate,
}: {
  hierarchy: Hierarchy;
  id?: string;
  pendingSlug?: string;
  selected: string;
  onSelect: (id: string) => void;
  translate: AdminTranslate;
}) {
  const { pages } = hierarchy;
  const current = pages?.find((entry) => entry.id === selected);

  return (
    <>
      {!!pages?.length && !id && (
        <HierarchyPageSelect
          pages={pages}
          selected={selected}
          onSelect={onSelect}
          translate={translate}
        />
      )}
      {current && pages && (
        <HierarchyFields
          key={current.id}
          pendingSlug={pendingSlug}
          current={current}
          pages={pages}
          translate={translate}
          onSaved={(updated: HierarchyPage) =>
            hierarchy.setPages(
              pages.map((entry) => (entry.id === updated.id ? updated : entry)),
            )
          }
        />
      )}
    </>
  );
}

function HierarchyPageSelect({
  pages,
  selected,
  onSelect,
  translate,
}: {
  pages: HierarchyPage[];
  selected: string;
  onSelect: (id: string) => void;
  translate: AdminTranslate;
}) {
  return (
    <Select
      label={translate("pages.page")}
      value={selected}
      onChangeAction={onSelect}
      options={[
        { value: "", label: translate("pages.selectPage") },
        ...pages.map((entry) => ({
          value: entry.id,
          label: lineageLabel(entry.id, pages),
        })),
      ]}
    />
  );
}

function HierarchyStatus({
  hierarchy,
  onRetry,
  translate,
}: {
  hierarchy: Hierarchy;
  onRetry: () => void;
  translate: AdminTranslate;
}) {
  const { attempt, pages, failure } = hierarchy;

  return (
    <>
      {failure && (
        <p role="alert">
          {failure === "unauthorized"
            ? translate("pages.hierarchyForbidden")
            : translate("pages.unableToLoadPageHierarchy")}
        </p>
      )}
      {failure === "failed" && (
        <AdminButton onClick={onRetry}>{translate("pages.retry")}</AdminButton>
      )}
      {!!attempt && (
        <p role="status">
          {!pages && !failure && translate("pages.loadingPageHierarchy")}
          {pages?.length === 0 && translate("pages.noPagesFound")}
        </p>
      )}
    </>
  );
}
