"use client";

import { useEffect, useId, useState } from "react";
import { z } from "zod";

import { ApiRequestError, jsonResult } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton, Select } from "@/ui/primitives";

import type { HierarchyFieldProps, PageOption } from "./HierarchyField.types";

const pageOptions = z.array(z.object({ id: z.string(), title: z.string() }));

type Lookup =
  | { status: "loading" | "failed" | "unauthorized" }
  | { status: "loaded"; options: PageOption[] };

export default function HierarchyField({
  parentId,
  onChangeAction,
}: HierarchyFieldProps) {
  const translate = useTranslations();

  const [lookup, setLookup] = useState<Lookup>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const selectId = useId();

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      const [data, error] = await jsonResult<unknown>(
        "/api/pages?select=parent",
        {
          signal: controller.signal,
        },
      );

      if (controller.signal.aborted) {
        return;
      }

      const parsed = pageOptions.safeParse(data);

      if (!error && parsed.success) {
        setLookup({ status: "loaded", options: parsed.data });
      } else if (
        error instanceof ApiRequestError &&
        [401, 403].includes(error.status)
      ) {
        setLookup({ status: "unauthorized" });
      } else {
        setLookup({ status: "failed" });
      }
    }

    void load();

    return () => controller.abort();
  }, [attempt]);

  function retry() {
    document.getElementById(selectId)?.focus();
    setLookup({ status: "loading" });
    setAttempt(attempt + 1);
  }

  const options = lookup.status === "loaded" ? lookup.options : [];
  const loading = lookup.status === "loading";
  const failure =
    lookup.status === "unauthorized"
      ? translate("pages.parentPagesForbidden")
      : lookup.status === "failed"
        ? translate("pages.unableToLoadParentPages")
        : undefined;

  return (
    <>
      <Select
        id={selectId}
        label={translate("pages.parentPage")}
        fullWidth
        value={parentId ?? ""}
        error={failure}
        options={[
          {
            value: "",
            label: translate("pages.noParent"),
            disabled: lookup.status !== "loaded",
          },
          ...(parentId && !options.some(({ id }) => id === parentId)
            ? [
                {
                  value: parentId,
                  label: translate("pages.currentParentPage"),
                },
              ]
            : []),
          ...options.map(({ id, title }) => ({ value: id, label: title })),
        ]}
        onChangeAction={(val) => onChangeAction(val ? String(val) : null)}
      />
      <p role="status">
        {loading && translate("pages.loadingParentPages")}
        {lookup.status === "loaded" &&
          !options.length &&
          translate("pages.noParentPages")}
      </p>
      {lookup.status === "failed" && (
        <AdminButton onClick={retry}>{translate("pages.retry")}</AdminButton>
      )}
    </>
  );
}
