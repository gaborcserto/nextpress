import { z } from "zod";

export const publicationState = z.enum([
  "DRAFT",
  "PUBLISHED",
  "SCHEDULED",
  "MISSING_DATE",
]);
export const date = z.iso.datetime({ offset: true });
export const nullableString = z.string().nullable();
export const listingKind = z.enum(["POSTS", "PRODUCTS", "EVENTS"]).nullable();
