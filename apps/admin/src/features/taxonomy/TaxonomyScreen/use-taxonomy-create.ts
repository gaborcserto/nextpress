import { slugify } from "@nextpress/shared/slugify";
import { useRef, useState } from "react";

import { ApiRequestError, jsonFetcher } from "@/lib/api/client";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { showToast } from "@/ui/utils";

import { createTagAction } from "../tag.client";
import { taxonomyCopy } from "./taxonomy-copy";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { TaxonomyTranslate } from "./TaxonomyScreen.types";

type CreateOptions = {
  isCategory: boolean;
  reload: () => void;
  translate: TaxonomyTranslate;
};

async function createEntry(isCategory: boolean, name: string, slug: string) {
  if (isCategory) {
    await jsonFetcher("/api/admin/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, slug }),
    });
  } else {
    await createTagAction(name);
  }
}

// A duplicate slug has its own wording; other failures use the generic create copy.
function createFailureMessage(
  failure: unknown,
  isCategory: boolean,
  translate: TaxonomyTranslate,
) {
  const key: AdminMessageKey =
    failure instanceof ApiRequestError && failure.status === 409
      ? "taxonomy.duplicateSlug"
      : apiErrorMessageKey(failure, "taxonomy.createError");

  return translate(key, { item: translate(taxonomyCopy(isCategory).itemName) });
}

// The create dialog. A pending create blocks a second submit, including one started
// before React re-renders with the disabled state.
export function useTaxonomyCreate({
  isCategory,
  reload,
  translate,
}: CreateOptions) {
  const copy = taxonomyCopy(isCategory);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const slug = slugify(name);
  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const canCreate =
    name.trim().length > 0 && slug.trim().length > 0 && !creating;

  async function onCreate() {
    if (!canCreate || creatingRef.current) {
      return;
    }

    creatingRef.current = true;
    setCreating(true);
    setError(null);

    try {
      await createEntry(isCategory, name.trim(), slug);
      setName("");
      setOpen(false);
      reload();
      showToast(translate(copy.created), "success");
    } catch (failure) {
      setError(createFailureMessage(failure, isCategory, translate));
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }

  function close() {
    if (!creatingRef.current) {
      setOpen(false);
      setName("");
      setError(null);
    }
  }

  return {
    open,
    openDialog: () => setOpen(true),
    name,
    setName,
    slug,
    creating,
    error,
    canCreate,
    onCreate,
    close,
  };
}
