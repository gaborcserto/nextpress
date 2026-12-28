import {
  MediaAssetSchema,
  MediaEditSchema,
  type MediaDetails as Asset,
} from "@nextpress/shared/media";
import { useState } from "react";

import { ApiRequestError, apiFetch, jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";

/** Deletes the media record; a conflict means it is still referenced. */
async function requestDelete(id: string) {
  const response = await apiFetch(`/api/media/${id}`, { method: "DELETE" });

  if (!response.ok) {
    throw new ApiRequestError("Delete failed", response.status);
  }
}

/** Sends the changed metadata and returns the record as the server now holds it. */
async function requestSave(endpoint: string, body: unknown) {
  const response = await jsonFetcher<unknown>(endpoint, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  return MediaAssetSchema.parse(response);
}

/** The editable fields as the form submits them; documents have no alt text and images may be decorative. */
function metadataChanges(
  form: FormData,
  documents: boolean,
  decorative: boolean,
) {
  const alt = String(form.get("alt") ?? "").trim();

  return MediaEditSchema.safeParse({
    title: form.get("title"),
    alt: documents ? null : decorative ? "" : alt || null,
    caption: form.get("caption"),
    description: form.get("description"),
  });
}

/** Deletes the record and reports the outcome in the confirmation dialog; a conflict means it is still referenced. */
async function removeRecord({
  state,
  text,
  onDelete,
}: {
  state: MetadataState;
  text: (key: "deleteConflict" | "deleteError") => string;
  onDelete: () => void;
}) {
  state.setDeleting(true);
  state.setDeleteFailure("");

  try {
    await requestDelete(state.asset.id);
    onDelete();
  } catch (error) {
    state.setDeleteFailure(
      error instanceof ApiRequestError && error.status === 409
        ? text("deleteConflict")
        : text("deleteError"),
    );
  } finally {
    state.setDeleting(false);
  }
}

/**
 * Whether the form differs from the saved record. The fields are uncontrolled, so this reads the
 * current values from the form; alt text is not compared for documents, which have none.
 */
export function metadataDirty(
  form: HTMLFormElement,
  asset: Asset,
  documents: boolean,
) {
  const values = new FormData(form);

  const read = (name: string) => String(values.get(name) ?? "").trim();
  const changed =
    read("title") !== (asset.title ?? "").trim() ||
    read("caption") !== (asset.caption ?? "").trim() ||
    read("description") !== (asset.description ?? "").trim();

  if (documents) {
    return changed;
  }

  const decorative =
    form.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked ??
    false;

  return (
    changed ||
    decorative !== (asset.alt === "") ||
    (!decorative && read("alt") !== (asset.alt ?? "").trim())
  );
}

/** The form's fields, flags and feedback messages for one record. */
export function useMetadataState(initial: Asset) {
  const [asset, setAsset] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [decorative, setDecorative] = useState(initial.alt === "");
  const [altDraft, setAltDraft] = useState(initial.alt ?? "");
  const [showGif, setShowGif] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [deleteFailure, setDeleteFailure] = useState("");

  return {
    asset,
    setAsset,
    dirty,
    setDirty,
    decorative,
    setDecorative,
    altDraft,
    setAltDraft,
    showGif,
    setShowGif,
    viewing,
    setViewing,
    confirm,
    setConfirm,
    saving,
    setSaving,
    deleting,
    setDeleting,
    notice,
    setNotice,
    failure,
    setFailure,
    deleteFailure,
    setDeleteFailure,
  };
}

export type MetadataState = ReturnType<typeof useMetadataState>;

/** Copy, save and delete for a media record, with the feedback each one shows. */
export function useMetadataActions({
  state,
  endpoint,
  documents,
  onChange,
  onDelete,
}: {
  state: MetadataState;
  endpoint: string;
  documents: boolean;
  onChange: () => void;
  onDelete: () => void;
}) {
  const text = useTranslations("media");

  function remove() {
    return removeRecord({ state, text, onDelete });
  }

  async function copy(value: string, label: string) {
    state.setFailure("");

    try {
      await navigator.clipboard.writeText(value);
      state.setNotice(text("copied"));
    } catch {
      state.setFailure(`${label}: ${text("copyError")}`);
    }
  }

  async function save(form: FormData) {
    const changes = metadataChanges(form, documents, state.decorative);

    if (!changes.success) {
      state.setFailure(text("saveError"));

      return;
    }

    state.setSaving(true);
    state.setFailure("");
    state.setNotice("");

    try {
      const saved = await requestSave(endpoint, changes.data);
      state.setAsset({ ...state.asset, ...saved });
      // The saved values are the new baseline, so Save is disabled until the next change.
      state.setDirty(false);
      state.setNotice(text("saved"));
      onChange();
    } catch {
      state.setFailure(text("saveError"));
    } finally {
      state.setSaving(false);
    }
  }

  return { remove, copy, save };
}
