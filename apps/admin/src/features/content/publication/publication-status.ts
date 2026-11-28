import type { ContentListSchema } from "@nextpress/shared/api-contracts";
import type { z } from "zod";

type ContentListRecord = z.infer<typeof ContentListSchema>["items"][number];
export type PublicationState = ContentListRecord["publicationState"];
export type PublicationFields = {
  status: ContentListRecord["status"];
  publishedAt?: string | null;
};

export const publicationLabels = {
  DRAFT: "content.publicationState.draft",
  PUBLISHED: "content.publicationState.published",
  SCHEDULED: "content.publicationState.scheduled",
  MISSING_DATE: "content.publicationState.missingDate",
} as const satisfies Record<PublicationState, string>;

export function savedPublicationState({
  status,
  publishedAt,
}: PublicationFields): PublicationState {
  if (status === "DRAFT") {
    return "DRAFT";
  }

  if (!publishedAt) {
    return "MISSING_DATE";
  }

  return Date.parse(publishedAt) > Date.now() ? "SCHEDULED" : "PUBLISHED";
}
