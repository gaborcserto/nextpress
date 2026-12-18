"use client";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Badge } from "@/ui/primitives/Badge";

import { publicationLabels, type PublicationState } from "./publication-status";

/**
 * Shared content status pill for lists, dashboards, menus and editors.
 * Colours come from the status tokens so both themes stay in step.
 */
export function StatusPill({ status }: { status: PublicationState }) {
  const translate = useTranslations();

  return (
    <Badge data-publication-state={status}>
      {translate(publicationLabels[status])}
    </Badge>
  );
}
