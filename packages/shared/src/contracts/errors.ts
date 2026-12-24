import { z } from "zod";

export const unsupportedMediaAnimationIssue =
  "validation.unsupportedMediaAnimation";

export const ValidationIssueCodeSchema = z.enum([
  "validation.invalidType",
  "validation.invalidFormat",
  "validation.invalidValue",
  "validation.tooSmall",
  "validation.tooBig",
  "validation.unrecognizedFields",
  "validation.pageDocumentTooLarge",
  "validation.duplicateBlockId",
  unsupportedMediaAnimationIssue,
]);

export const protectedSystemPageConflict = "PROTECTED_SYSTEM_PAGE_IDENTITY";

/** The Homepage must stay published; it can be edited but never moved to draft. */
export const protectedHomepageStatusConflict = "PROTECTED_HOMEPAGE_STATUS";

/** A page selected as the published Homepage base cannot be deleted or change its layout. */
export const homepageBaseInUseConflict = "HOMEPAGE_BASE_IN_USE";

export const ApiErrorSchema = z.object({
  code: z.string().optional(),
  error: z.string(),
  issues: z
    .array(
      z.object({
        path: z.string().nullable(),
        message: z.string(),
        code: z.string().optional(),
      }),
    )
    .optional(),
});
