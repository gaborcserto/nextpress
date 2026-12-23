import "server-only";

import {
  displayNameSchema,
  emailSchema,
  passwordSchema,
  MAX_PASSWORD_LENGTH,
} from "@nextpress/shared/auth-policy";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { z } from "zod";

import { authAbusePolicy } from "./abuse-policy.server";

const ProfileUpdateSchema = z
  .strictObject({
    name: displayNameSchema.optional(),
    image: z.string().max(2048).nullable().optional(),
  })
  .refine(({ name, image }) => name !== undefined || image !== undefined);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const accountPolicy = createAuthMiddleware(async (ctx) => {
  // No delivery infrastructure is configured. Do not mint recovery tokens or
  // claim delivery, including for OAuth-only accounts or unknown addresses.
  if (
    ctx.path === "/request-password-reset" ||
    ctx.path === "/reset-password" ||
    ctx.path?.startsWith("/reset-password/") ||
    ctx.path === "/send-verification-email" ||
    ctx.path === "/verify-email"
  ) {
    throw new APIError("SERVICE_UNAVAILABLE", {
      code: "ACCOUNT_EMAIL_UNAVAILABLE",
      message:
        "Email verification and password recovery are unavailable. Contact an administrator.",
    });
  }

  await authAbusePolicy(ctx);

  const body: unknown = ctx.body;

  if (!isRecord(body)) {
    return;
  }

  if (ctx.path === "/update-user") {
    return { context: { body: profileUpdateBody(body) } };
  }

  return { context: { body: accountBody(ctx.path, body) } };
});

function profileUpdateBody(input: Record<string, unknown>) {
  const profile = ProfileUpdateSchema.safeParse(input);

  if (!profile.success) {
    throw new APIError("BAD_REQUEST", {
      code: "INVALID_INPUT",
      message: "Invalid profile update",
    });
  }

  return profile.data;
}

/** Validates and normalizes a credential or account body; the caller cannot opt out of any step. */
function accountBody(path: string | undefined, input: Record<string, unknown>) {
  if (path === "/sign-up/email") {
    assertSignUpFields(input);
  }

  const normalized = { ...input };

  // The caller cannot opt out: Better Auth revokes all old sessions and issues
  // a fresh current session when this supported flag is true.
  if (path === "/change-password") {
    normalized.revokeOtherSessions = true;
  }

  for (const field of ["email", "newEmail"] as const) {
    if (!(field in input)) {
      continue;
    }

    const result = emailSchema.safeParse(input[field]);

    if (!result.success) {
      throw new APIError("BAD_REQUEST", {
        code: "INVALID_EMAIL",
        message: "Invalid email",
      });
    }

    normalized[field] = result.data;
  }

  assertPasswordPolicy(path, input);

  return normalized;
}

function assertSignUpFields(input: Record<string, unknown>) {
  if ("role" in input || "roleId" in input) {
    throw new APIError("BAD_REQUEST", {
      code: "INVALID_INPUT",
      message: "Role assignment is not allowed",
    });
  }

  if (typeof input.name === "string" && input.name.length > 200) {
    throw new APIError("BAD_REQUEST", {
      code: "INVALID_INPUT",
      message: "Name is too long",
    });
  }

  if (typeof input.image === "string" && input.image.length > 2048) {
    throw new APIError("BAD_REQUEST", {
      code: "INVALID_INPUT",
      message: "Image URL is too long",
    });
  }
}

function assertPasswordPolicy(
  path: string | undefined,
  input: Record<string, unknown>,
) {
  const newPassword =
    path === "/sign-up/email" ? input.password : input.newPassword;

  if (newPassword !== undefined) {
    const result = passwordSchema.safeParse(newPassword);

    if (!result.success) {
      throw new APIError("BAD_REQUEST", {
        code: "INVALID_PASSWORD",
        message: result.error.issues[0]?.message ?? "Invalid password",
      });
    }
  }

  for (const field of ["password", "currentPassword"] as const) {
    if (
      typeof input[field] === "string" &&
      input[field].length > MAX_PASSWORD_LENGTH
    ) {
      throw new APIError("BAD_REQUEST", {
        code: "PASSWORD_TOO_LONG",
        message: "Password is too long",
      });
    }
  }
}
