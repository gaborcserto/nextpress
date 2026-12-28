import { slugify } from "@nextpress/shared/slugify";
import { useState, type FormEvent } from "react";

import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { showToast } from "@/ui/utils";

import { updateTagAdminAction } from "../tag.client";
import { taxonomyCopy } from "./taxonomy-copy";

import type { TagUsageRow, TaxonomyTranslate } from "./TaxonomyScreen.types";

type EditOptions = {
  isCategory: boolean;
  reload: () => void;
  translate: TaxonomyTranslate;
};

// The inline edit dialog for one tag or category; the slug follows the typed value.
export function useTaxonomyEdit({
  isCategory,
  reload,
  translate,
}: EditOptions) {
  const copy = taxonomyCopy(isCategory);
  const [editingTag, setEditingTag] = useState<TagUsageRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Save is enabled only when the normalized name or slug differs from the tag being edited.
  const dirty =
    editingTag !== null &&
    (editName.trim() !== editingTag.name ||
      slugify(editSlug) !== editingTag.slug);

  function startEdit(tag: TagUsageRow) {
    setEditingTag(tag);
    setEditName(tag.name);
    setEditSlug(tag.slug);
    setError(null);
  }

  async function saveTagEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      !editingTag ||
      !dirty ||
      !editName.trim() ||
      !editSlug.trim() ||
      saving
    ) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await updateTagAdminAction(editingTag.id, {
        name: editName.trim(),
        slug: slugify(editSlug),
      });
      setEditingTag(null);
      reload();
      showToast(translate(copy.updated), "success");
    } catch (cause) {
      setError(translate(apiErrorMessageKey(cause, "taxonomy.updateError")));
    } finally {
      setSaving(false);
    }
  }

  function close() {
    if (!saving) {
      setEditingTag(null);
      setError(null);
    }
  }

  return {
    editingTag,
    startEdit,
    editName,
    setEditName,
    editSlug,
    setEditSlug,
    dirty,
    saving,
    error,
    saveTagEdit,
    close,
  };
}
