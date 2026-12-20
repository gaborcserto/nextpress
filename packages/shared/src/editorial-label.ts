import { z } from "zod";

/**
 * Editorial labels describe how a story was produced. They are not categories or tags, and a
 * label never implies live coverage: "Live" is a presentation label only.
 */
export const EDITORIAL_LABELS = [
  "EXCLUSIVE",
  "OPINION",
  "ANALYSIS",
  "LIVE",
] as const;

export const EditorialLabelSchema = z.enum(EDITORIAL_LABELS);

export type EditorialLabel = z.infer<typeof EditorialLabelSchema>;
