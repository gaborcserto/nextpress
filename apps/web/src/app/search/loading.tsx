import { UiText } from "@/lib/i18n/client";
import { MagazineLoadingSkeleton } from "@/templates/magazine/MagazineLoadingSkeleton";
import { MinimalLoadingSkeleton } from "@/templates/minimal/MinimalLoadingSkeleton";

/**
 * Search results are loading. The root layout sets the active template before content streams, so
 * CSS chooses the matching placeholder. Search never calls notFound(), so streaming this state is safe.
 */
export default function Loading() {
  return (
    <div role="status" aria-live="polite">
      <span className="visually-hidden">
        <UiText id="search.loading" />
      </span>
      <MinimalLoadingSkeleton />
      <MagazineLoadingSkeleton />
    </div>
  );
}
