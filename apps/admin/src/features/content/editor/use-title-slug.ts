import { slugify } from "@nextpress/shared/slugify";
import { useState, type Dispatch, type SetStateAction } from "react";

type TitleSlugValues = { title: string; slug: string };

/**
 * The slug follows the title until the author edits it; "match title" restores that link.
 * Updates use the functional form so a fast title edit never writes a stale title.
 */
export function useTitleSlug<T extends TitleSlugValues>({
  setForm,
  initiallyCustomized,
  clearFieldError,
}: {
  setForm: Dispatch<SetStateAction<T>>;
  initiallyCustomized: boolean;
  clearFieldError: (key: "slug") => void;
}) {
  const [slugEdited, setSlugEdited] = useState(initiallyCustomized);

  const onTitleChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      title: value,
      slug: slugEdited ? prev.slug : slugify(value),
    }));
  };

  const onSlugChange = (value: string) => {
    setSlugEdited(true);
    setForm((prev) => ({ ...prev, slug: slugify(value) }));
    clearFieldError("slug");
  };

  const matchTitleSlug = () => {
    setSlugEdited(false);
    setForm((prev) => ({ ...prev, slug: slugify(prev.title) }));
    clearFieldError("slug");
  };

  return { slugEdited, onTitleChange, onSlugChange, matchTitleSlug };
}
