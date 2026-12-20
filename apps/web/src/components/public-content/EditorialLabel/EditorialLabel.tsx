import { UiText } from "@/lib/i18n/client";

import type { EditorialLabel as Label } from "@nextpress/shared/editorial-label";

/** Each label has its own translated name; the wording never implies live coverage. */
const labelTextIds = {
  EXCLUSIVE: "editorialLabel.exclusive",
  OPINION: "editorialLabel.opinion",
  ANALYSIS: "editorialLabel.analysis",
  LIVE: "editorialLabel.live",
} as const;

/** Renders nothing for a story without a label, so cards keep their layout. */
export function EditorialLabel({
  label,
  className,
}: {
  label: Label | null | undefined;
  className?: string;
}) {
  if (!label) {
    return null;
  }

  return (
    <span className={className}>
      <UiText id={labelTextIds[label]} />
    </span>
  );
}
