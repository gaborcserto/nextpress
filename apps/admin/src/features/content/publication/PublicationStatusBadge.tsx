"use client";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Badge } from "@/ui/primitives/Badge";

import { publicationLabels, type PublicationState } from "./publication-status";

export function PublicationStatusBadge({
  status,
}: {
  status: PublicationState;
}) {
  const translate = useTranslations();

  return (
    <Badge data-publication-state={status}>
      {translate(publicationLabels[status])}
    </Badge>
  );
}
