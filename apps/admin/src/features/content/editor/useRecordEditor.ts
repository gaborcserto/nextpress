import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";

import { jsonFetcher } from "@/lib/api";
import { useAdminLocale } from "@/lib/i18n/admin-locale";
import { createAdminTranslations } from "@/lib/i18n/messages";
import { showToast } from "@/ui/utils";

import {
  recordSaveRevalidation,
  prepareRecordUpdate,
  reportRecordSaveFailure,
  type readRecordUpdateResponse,
  type RecordSaveOutcome,
  type RecordUpdate,
} from "./record-save";

import type { PublicationFields } from "../publication/publication-status";

type RecordEditorValues = PublicationFields & { title: string; slug: string };

type RecordEditorOptions<T> = {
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
    values: RecordUpdate<T>,
    expectedVersion: number,
  ) => Promise<Awaited<ReturnType<typeof readRecordUpdateResponse>>>;
};

type Locale = ReturnType<typeof useAdminLocale>;
type Namespace = "pages" | "posts";
type Versioned<T> = T & { workingVersion: number };

export function useRecordEditor<T extends RecordEditorValues>({
  id,
  endpoint,
  listHref,
  label,
  initial,
  create,
  update,
}: RecordEditorOptions<T>) {
  const isEdit = !!id;
  const record = useRecordLoad<T>(id, endpoint);
  const save = useRecordSave({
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

function useRecordLoad<T extends RecordEditorValues>(
  id: string | undefined,
  endpoint: string,
) {
  const { data, error, isLoading, mutate } = useSWR<{
    item: Versioned<T>;
  }>(id ? `${endpoint}/${id}` : null, jsonFetcher, recordSaveRevalidation);

  return { data, error, isLoading, mutate };
}

function useRecordSave<T extends RecordEditorValues>({
  id,
  record,
  listHref,
  label,
  create,
  update,
}: {
  id: string | undefined;
  record: ReturnType<typeof useRecordLoad<T>>;
  listHref: string;
  label: "Page" | "Post";
  create: RecordEditorOptions<T>["create"];
  update: RecordEditorOptions<T>["update"];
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

  const handleSubmit = async (values: T): Promise<RecordSaveOutcome> => {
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
function persistValues<T extends RecordEditorValues>({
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
  record: ReturnType<typeof useRecordLoad<T>>;
  values: T;
  create: RecordEditorOptions<T>["create"];
  update: RecordEditorOptions<T>["update"];
  listHref: string;
  router: ReturnType<typeof useRouter>;
  locale: Locale;
  namespace: Namespace;
}): Promise<RecordSaveOutcome> {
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
async function runSave<T extends RecordEditorValues>({
  savingRef,
  setSaving,
  ...request
}: Parameters<typeof persistValues<T>>[0] & {
  savingRef: { current: boolean };
  setSaving: (saving: boolean) => void;
}): Promise<RecordSaveOutcome> {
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
function saveWarning<T extends RecordEditorValues>(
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
async function saveExisting<T extends RecordEditorValues>({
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
    submittedValues: RecordUpdate<T>,
  ) => Promise<Awaited<ReturnType<typeof readRecordUpdateResponse>>>;
  refresh: (next: Versioned<T>) => Promise<unknown>;
  locale: Locale;
  namespace: Namespace;
}): Promise<RecordSaveOutcome> {
  const result = await save(prepareRecordUpdate(values, current));

  if (!result.ok) {
    reportRecordSaveFailure(locale, result.status, true, result.issueCode);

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
  create: RecordEditorOptions<T>["create"];
  listHref: string;
  router: ReturnType<typeof useRouter>;
  locale: Locale;
  namespace: Namespace;
}): Promise<RecordSaveOutcome> {
  const result = await create(values);

  if (!result.ok) {
    reportRecordSaveFailure(locale, result.status, false, result.issueCode);

    return false;
  }

  showToast(createAdminTranslations(locale, namespace)("created"), "success");
  router.push(listHref);

  return true;
}
