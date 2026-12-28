import { z } from "zod";

import { ROLES } from "../roles";
import { date, nullableString } from "./shared-fields";
import { displayNameSchema } from "../utils/auth-policy";

export const MAX_PROFILE_NAME_LENGTH = 100;
export const MAX_PROFILE_WEBSITE_LENGTH = 2048;
export const MAX_PROFILE_BIOGRAPHY_LENGTH = 2000;

// Blank text is stored as null, so clearing a field and never filling it read the same way.
const optionalLine = z
  .string()
  .trim()
  .max(MAX_PROFILE_NAME_LENGTH)
  .nullable()
  .transform((value) => value || null);

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);

    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

const websiteField = z
  .string()
  .trim()
  .max(MAX_PROFILE_WEBSITE_LENGTH)
  .nullable()
  .transform((value) => value || null)
  .refine(
    (value) => value === null || isHttpUrl(value),
    "Enter a website address that starts with http:// or https://.",
  );

// Biography is plain text: it is stored and rendered as text, never as markup.
const biographyField = z
  .string()
  .trim()
  .max(MAX_PROFILE_BIOGRAPHY_LENGTH)
  .nullable()
  .transform((value) => value || null);

const avatarMediaIdField = z.string().min(1).max(64).nullable();

// Unknown keys are rejected, so a request cannot set roles, identities or sessions through the profile.
export const ProfileUpdateSchema = z.strictObject({
  name: displayNameSchema.optional(),
  firstName: optionalLine.optional(),
  lastName: optionalLine.optional(),
  website: websiteField.optional(),
  biography: biographyField.optional(),
  avatarMediaId: avatarMediaIdField.optional(),
});
export type ProfileUpdate = z.infer<typeof ProfileUpdateSchema>;

const count = z.number().int().nonnegative();

// Each count uses the same definition as the content list it links to (see docs/features.md).
export const AuthorContentStatsSchema = z.object({
  posts: count,
  pages: count,
  drafts: count,
});
export type AuthorContentStats = z.infer<typeof AuthorContentStatsSchema>;

const avatarSchema = z
  .object({
    id: z.string(),
    url: z.string(),
    alt: nullableString,
  })
  .nullable();

export const ProfileSchema = z.object({
  id: z.string(),
  name: nullableString,
  email: nullableString,
  emailVerified: z.boolean(),
  createdAt: date,
  role: z.enum(ROLES).nullable(),
  // Provider image from sign-in; a local avatar, when set, takes precedence in the Admin.
  image: nullableString,
  avatar: avatarSchema,
  firstName: nullableString,
  lastName: nullableString,
  website: nullableString,
  biography: nullableString,
  stats: AuthorContentStatsSchema,
});
export type Profile = z.infer<typeof ProfileSchema>;

export const AdminUserListItemSchema = z.object({
  id: z.string(),
  name: nullableString,
  email: nullableString,
  emailVerified: z.boolean(),
  roleName: z.enum(ROLES).nullable(),
  createdAt: date,
  updatedAt: date,
  image: nullableString,
  avatar: avatarSchema,
  stats: AuthorContentStatsSchema,
});
export type AdminUserListItem = z.infer<typeof AdminUserListItemSchema>;
