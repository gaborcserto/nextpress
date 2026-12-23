import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";
import { useAdminLocale } from "@/lib/i18n/admin-locale";
import { createAdminTranslations } from "@/lib/i18n/messages";
import { showToast } from "@/ui/utils";

import {
  legacyEditorRevalidation,
  prepareLegacyUpdate,
  reportLegacySaveFailure,
  type readLegacyUpdateResponse,
  type LegacySaveOutcome,
  type LegacyUpdate,
} from "./legacy-editor";

import type { PublicationFields } from "../publication/publication-status";

type LegacyEditorValues = PublicationFields & { title: string; slug: string };

type LegacyEditorOptions<T> = {
  id?: string;
  endpoint: string;
  listHref: string;
  label: "Page" | "Post";
  initial: T;
  create: (
    values: T,
  ) => Promise<{ ok: boolean; status: number; issueCode?: string }>;
  update: (
    id: string,
    values: LegacyUpdate<T>,
    expectedVersion: number,
  ) => Promise<Awaited<ReturnType<typeof readLegacyUpdateResponse>>>;
};

type Locale = ReturnType<typeof useAdminLocale>;
type Namespace = "pages" | "posts";
type Versioned<T> = T & { workingVersion: number };

export function useLegacyEditor<T extends LegacyEditorValues>({
  id,
  endpoint,
  listHref,
  label,
  initial,
  create,
  update,
}: LegacyEditorOptions<T>) {
  const isEdit = !!id;
  const record = useLegacyRecord<T>(id, endpoint);
  const save = useLegacySave({
    id,
    record,
    listHref,
    label,
    create,
    update,
  });

  const item = isEdit ? (record.data?.item ?? null) : initial;
  const notFound = isEdit && !record.isLoading && !record.data?.item;

  return {
    isEdit,
    item,
    isLoading: record.isLoading,
    notFound,
    saving: save.saving,
    error: record.error,
    handleSubmit: save.handleSubmit,
  };
}

function useLegacyRecord<T extends LegacyEditorValues>(
  id: string | undefined,
  endpoint: string,
) {
  const { data, error, isLoading, mutate } = useSWR<{
    item: Versioned<T>;
  }>(id ? `${endpoint}/${id}` : null, jsonFetcher, legacyEditorRevalidation);

  return { data, error, isLoading, mutate };
}

function useLegacySave<T extends LegacyEditorValues>({
  id,
  record,
  listHref,
  label,
  create,
  update,
}: {
  id: string | undefined;
  record: ReturnType<typeof useLegacyRecord<T>>;
  listHref: string;
  label: "Page" | "Post";
  create: LegacyEditorOptions<T>["create"];
  update: LegacyEditorOptions<T>["update"];
}) {
  const router = useRouter();
  const locale = useAdminLocale();
  const localeRef = useRef(locale);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const namespace: Namespace = label === "Page" ? "pages" : "posts";

  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  const handleSubmit = async (values: T): Promise<LegacySaveOutcome> => {
    if (savingRef.current) {
      return false;
    }

    const warning = saveWarning(values, id, record.data?.item);

    if (warning) {
      return warnBeforeSave(localeRef.current, warning);
    }

    return runSave({
      savingRef,
      setSaving,
      id,
      record,
      values,
      create,
      update,
      listHref,
      router,
      locale: localeRef.current,
      namespace,
    });
  };

  return { saving, handleSubmit };
}

/** Updates the loaded item when an id is present; otherwise creates a new one. */
function persistValues<T extends LegacyEditorValues>({
  id,
  record,
  values,
  create,
  update,
  listHref,
  router,
  locale,
  namespace,
}: {
  id: string | undefined;
  record: ReturnType<typeof useLegacyRecord<T>>;
  values: T;
  create: LegacyEditorOptions<T>["create"];
  update: LegacyEditorOptions<T>["update"];
  listHref: string;
  router: ReturnType<typeof useRouter>;
  locale: Locale;
  namespace: Namespace;
}): Promise<LegacySaveOutcome> {
  if (id && record.data) {
    const current = record.data.item;

    return saveExisting({
      current,
      values,
      save: (submittedValues) =>
        update(id, submittedValues, current.workingVersion),
      refresh: (next) => record.mutate({ item: next }, { revalidate: false }),
      locale,
      namespace,
    });
  }

  return createItem({ values, create, listHref, router, locale, namespace });
}

/** Holds the saving flag for one submit, reports network failures and returns the outcome. */
async function runSave<T extends LegacyEditorValues>({
  savingRef,
  setSaving,
  ...request
}: Parameters<typeof persistValues<T>>[0] & {
  savingRef: { current: boolean };
  setSaving: (saving: boolean) => void;
}): Promise<LegacySaveOutcome> {
  savingRef.current = true;
  setSaving(true);

  try {
    return await persistValues(request);
  } catch {
    showToast(
      createAdminTranslations(request.locale, "errors")("network"),
      "error",
    );

    return false;
  } finally {
    savingRef.current = false;
    setSaving(false);
  }
}

/** The first problem that blocks a save, or null when the values can be sent. */
function saveWarning<T extends LegacyEditorValues>(
  values: T,
  id: string | undefined,
  current: Versioned<T> | undefined,
): "titleAndSlugRequired" | "reloadBeforeSaving" | null {
  if (!values.title || !values.slug) {
    return "titleAndSlugRequired";
  }

  if (id && current?.workingVersion === undefined) {
    return "reloadBeforeSaving";
  }

  return null;
}

/** Blocks a save with a content warning; the editor keeps its values. */
function warnBeforeSave(
  locale: Locale,
  key: "titleAndSlugRequired" | "reloadBeforeSaving",
): false {
  showToast(createAdminTranslations(locale, "content")(key), "warning");

  return false;
}

/** Sends a change to an existing item and refreshes the cache with the server's acknowledgement. */
async function saveExisting<T extends LegacyEditorValues>({
  current,
  values,
  save,
  refresh,
  locale,
  namespace,
}: {
  current: Versioned<T>;
  values: T;
  save: (
    submittedValues: LegacyUpdate<T>,
  ) => Promise<Awaited<ReturnType<typeof readLegacyUpdateResponse>>>;
  refresh: (next: Versioned<T>) => Promise<unknown>;
  locale: Locale;
  namespace: Namespace;
}): Promise<LegacySaveOutcome> {
  const result = await save(prepareLegacyUpdate(values, current));

  if (!result.ok) {
    reportLegacySaveFailure(locale, result.status, true, result.issueCode);

    return false;
  }

  const { workingVersion, ...publication } = result.acknowledgement;
  await refresh({ ...values, ...publication, workingVersion });
  showToast(createAdminTranslations(locale, namespace)("updated"), "success");

  return publication;
}

/** Creates a new item and returns to the list; a failed create keeps the editor open. */
async function createItem<T>({
  values,
  create,
  listHref,
  router,
  locale,
  namespace,
}: {
  values: T;
  create: LegacyEditorOptions<T>["create"];
  listHref: string;
  router: ReturnType<typeof useRouter>;
  locale: Locale;
  namespace: Namespace;
}): Promise<LegacySaveOutcome> {
  const result = await create(values);

  if (!result.ok) {
    reportLegacySaveFailure(locale, result.status, false, result.issueCode);

    return false;
  }

  showToast(createAdminTranslations(locale, namespace)("created"), "success");
  router.push(listHref);

  return true;
}
