"use client";

import {
  isPagePath,
  maxPageDepth,
  pageLayouts,
} from "@nextpress/shared/content";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { ApiRequestError, jsonFetcher, jsonResult } from "@/lib/api";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { useTranslations } from "@/lib/i18n/use-translations";
import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";
import { AdminButton, Input, Select } from "@/ui/primitives";

import type { AdminMessageKey } from "@/lib/i18n/messages";

type HierarchyPage = z.infer<typeof page>;
const page = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string(),
  layout: z.string(),
  parentId: z.string().nullable(),
  siblingOrder: z.number().int(),
});
const hierarchy = z.array(page);
const endpoint = "/api/admin/page-hierarchy";

function lineage(id: string | null, pages: HierarchyPage[]) {
  const result: HierarchyPage[] = [];

  while (id && result.length < maxPageDepth) {
    const ancestor = pages.find((entry) => entry.id === id);

    if (!ancestor || result.some((entry) => entry.id === id)) {
      break;
    }

    result.unshift(ancestor);
    id = ancestor.parentId;
  }

  return result;
}

export function PageHierarchy({
  id,
  pendingSlug,
}: {
  id?: string;
  pendingSlug?: string;
}) {
  const translate = useTranslations();

  const [attempt, setAttempt] = useState(0);
  const [pages, setPages] = useState<HierarchyPage[] | null>(null);
  const [selected, setSelected] = useState(id ?? "");
  const [failure, setFailure] = useState<"failed" | "unauthorized" | null>(
    null,
  );
  const summary = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!attempt) {
      return;
    }

    const controller = new AbortController();

    async function load() {
      const [data, error] = await jsonResult<unknown>(endpoint, {
        signal: controller.signal,
      });

      if (controller.signal.aborted) {
        return;
      }

      const parsed = hierarchy.safeParse(data);

      if (!error && parsed.success) {
        setPages(parsed.data);
      } else if (
        error instanceof ApiRequestError &&
        [401, 403].includes(error.status)
      ) {
        setFailure("unauthorized");
      } else {
        setFailure("failed");
      }
    }

    void load();

    return () => controller.abort();
  }, [attempt]);

  function retry() {
    summary.current?.focus();
    setFailure(null);
    setAttempt(attempt + 1);
  }

  const current = pages?.find((entry) => entry.id === selected);

  return (
    <details
      className="admin-surface admin-hierarchy-panel"
      onToggle={(event) => {
        if (event.currentTarget.open && !attempt) {
          setAttempt(1);
        }
      }}
    >
      <summary ref={summary} className="admin-hierarchy-heading">
        {translate("pages.pageHierarchy")}
      </summary>
      <div className="admin-hierarchy-content">
        {failure && (
          <p role="alert">
            {failure === "unauthorized"
              ? translate("pages.hierarchyForbidden")
              : translate("pages.unableToLoadPageHierarchy")}
          </p>
        )}
        {failure === "failed" && (
          <AdminButton onClick={retry}>{translate("pages.retry")}</AdminButton>
        )}
        {!!attempt && (
          <p role="status">
            {!pages && !failure && translate("pages.loadingPageHierarchy")}
            {pages?.length === 0 && translate("pages.noPagesFound")}
          </p>
        )}
        {!!pages?.length && !id && (
          <Select
            label={translate("pages.page")}
            value={selected}
            onChangeAction={setSelected}
            options={[
              { value: "", label: translate("pages.selectPage") },
              ...pages.map((entry) => ({
                value: entry.id,
                label: lineage(entry.id, pages)
                  .map(({ title }) => title)
                  .join(" / "),
              })),
            ]}
          />
        )}
        {current && pages && (
          <HierarchyFields
            key={current.id}
            pendingSlug={pendingSlug}
            current={current}
            pages={pages}
            onSaved={(updated) =>
              setPages(
                pages.map((entry) =>
                  entry.id === updated.id ? updated : entry,
                ),
              )
            }
          />
        )}
      </div>
    </details>
  );
}

function HierarchyFields({
  pendingSlug,
  current,
  pages,
  onSaved,
}: {
  pendingSlug?: string;
  current: HierarchyPage;
  pages: HierarchyPage[];
  onSaved: (page: HierarchyPage) => void;
}) {
  const translate = useTranslations();

  const [parentId, setParentId] = useState(current.parentId ?? "");
  const [order, setOrder] = useState(String(current.siblingOrder));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<AdminMessageKey | "">("");
  const [error, setError] = useState<AdminMessageKey | "">("");
  const parents = pages.filter(
    (candidate) =>
      !lineage(candidate.id, pages).some(({ id }) => id === current.id),
  );
  const children = pages
    .filter((candidate) => candidate.parentId === current.id)
    .sort(
      (left, right) =>
        left.siblingOrder - right.siblingOrder ||
        left.id.localeCompare(right.id),
    );
  const segments = [
    ...lineage(parentId, pages).map(({ slug }) => slug),
    pendingSlug || current.slug,
  ];
  const path =
    current.layout === pageLayouts.home
      ? "/"
      : isPagePath(segments)
        ? `/${segments.join("/")}`
        : `/pages/${segments.at(-1)}`;

  async function save() {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await jsonFetcher<unknown>(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: current.id,
          parentId: parentId || null,
          siblingOrder: Number(order),
          previousParentId: current.parentId,
          previousSiblingOrder: current.siblingOrder,
        }),
      });

      const saved = page
        .pick({ id: true, parentId: true, siblingOrder: true })
        .parse(result);

      onSaved({ ...current, ...saved });
      setMessage("pages.hierarchySaved");
    } catch (failure) {
      setError(
        failure instanceof ApiRequestError && failure.status === 409
          ? "pages.hierarchyConflict"
          : apiErrorMessageKey(failure, "pages.hierarchySaveError"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="space-y-3 py-3" disabled={busy}>
      <Select
        disabled={current.layout === pageLayouts.home}
        label={translate("pages.parent")}
        value={parentId}
        onChangeAction={setParentId}
        options={[
          { value: "", label: translate("menus.topLevel") },
          ...parents.map((entry) => ({
            value: entry.id,
            label: lineage(entry.id, pages)
              .map(({ title }) => title)
              .join(" / "),
          })),
        ]}
      />
      <Input
        aria-label={translate("pages.siblingOrder")}
        type="number"
        min={0}
        max={1000000}
        step={1}
        value={order}
        onChange={(event) => setOrder(event.target.value)}
      />
      <div className="flex min-w-0 gap-2">
        <span className="shrink-0">{translate("pages.path")}</span>
        <TruncatedText value={path} className="font-mono" />
      </div>
      <AdminButton
        disabled={
          !order ||
          !/^\d+$/.test(order) ||
          (parentId === (current.parentId ?? "") &&
            Number(order) === current.siblingOrder)
        }
        onClick={() => void save()}
      >
        {translate("pages.saveHierarchy")}
      </AdminButton>
      {error && <p role="alert">{error ? translate(error) : null}</p>}
      <p role="status">{message ? translate(message) : null}</p>
      <h3 className="font-medium">{translate("pages.children")}</h3>
      {children.length ? (
        <ul className="list-disc pl-5">
          {children.map((child) => (
            <li key={child.id}>
              <TruncatedText
                href={`/admin/pages/${child.id}`}
                className="underline"
                value={child.title}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p>{translate("pages.noChildren")}</p>
      )}
    </fieldset>
  );
}
