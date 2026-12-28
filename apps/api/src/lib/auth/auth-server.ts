import "server-only";

import { prisma } from "@nextpress/db/src/client";
import {
  emailSchema,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
} from "@nextpress/shared/auth-policy";
import { writeServerLog } from "@nextpress/shared/server-logging";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { cache } from "react";

import { forbid, unauthorized } from "@/lib/api";
import {
  readBoundedMutationRequest,
  requireTrustedMutation,
} from "@/lib/api/mutation.server";
import { apiLogContext } from "@/lib/api/request-log-context.server";
import { withRequestLogging } from "@/lib/api/request-logging.server";
import {
  authBudgets,
  limitMutation,
  type MutationLimit,
} from "@/lib/security/rate-limit.server";

import { limitAccountCreation } from "./abuse-policy.server";
import { accountPolicy } from "./account-policy.server";
import {
  buildSocialProviders,
  readOAuthProviderRows,
  operationalProviderNames,
  type OAuthProviderRow,
} from "./oauth-providers.server";
import {
  getAuthBaseURL,
  getAuthSecret,
  getTrustedOrigins,
} from "./origins.server";
import { hashPassword, verifyCredentialPassword } from "./password.server";
import { isRole, type RoleName } from "./roles";
import { verifyLogout } from "./session-policy.server";

function createAuth(providerRows: readonly OAuthProviderRow[]) {
  return betterAuth({
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    baseURL: getAuthBaseURL(),
    secret: getAuthSecret(),
    // No authoritative source IP is available. Targeted hooks also cover auth.api.
    rateLimit: { enabled: false },
    logger: authLogger(),
    advanced: authAdvanced(),
    emailAndPassword: emailAndPasswordOptions(),
    socialProviders: buildSocialProviders(providerRows),
    session: sessionOptions(),
    account: accountOptions(),
    user: userOptions(),
    databaseHooks: databaseHooks(),
    trustedOrigins: getTrustedOrigins(),
    hooks: { before: accountPolicy, after: verifyLogout },
    basePath: "/api/auth",
    plugins: [nextCookies()],
  });
}

/** Provider errors may contain remote responses, so only a bounded, text-free event is logged. */
function authLogger(): BetterAuthOptions["logger"] {
  return {
    log: (level) => {
      if (
        (level === "warn" || level === "error") &&
        authBudgets.consume("auth-log", 1, 60_000) === null
      ) {
        writeServerLog("api", "auth.operation.failed", apiLogContext());
      }
    },
  };
}

function authAdvanced(): BetterAuthOptions["advanced"] {
  return {
    ipAddress: { disableIpTracking: true },
    disableCSRFCheck: false,
    disableOriginCheck: false,
    useSecureCookies:
      process.env.NODE_ENV === "production" ||
      getAuthBaseURL().startsWith("https://"),
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
  };
}

function emailAndPasswordOptions(): BetterAuthOptions["emailAndPassword"] {
  return {
    enabled: true,
    autoSignIn: false,
    revokeSessionsOnPasswordReset: true,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: MAX_PASSWORD_LENGTH,
    // Addresses remain unverified until a real delivery service is integrated.
    requireEmailVerification: false,
    password: {
      hash: hashPassword,
      verify: verifyCredentialPassword,
    },
  };
}

function sessionOptions() {
  return {
    // Keep the existing seven-day window, but do not extend a stolen session
    // indefinitely through activity. Existing stored expiries remain valid.
    expiresIn: 60 * 60 * 24 * 7,
    disableSessionRefresh: true,
    cookieCache: { enabled: false },
    modelName: "Session",
    fields: {
      id: "id",
      token: "sessionToken",
      expiresAt: "expires",
      createdAt: "createdAt",
      updatedAt: "updatedAt",
      ipAddress: "ipAddress",
      userAgent: "userAgent",
      userId: "userId",
    },
  };
}

function accountOptions() {
  return {
    accountLinking: {
      disableImplicitLinking: true,
      trustedProviders: [],
      allowDifferentEmails: false,
    },
    modelName: "Account",
    fields: {
      providerId: "provider",
      accountId: "providerAccountId",
      refreshToken: "refresh_token",
      refreshTokenExpiresAt: "refresh_token_expires_at",
      accessToken: "access_token",
      accessTokenExpiresAt: "expires_at",
      tokenType: "token_type",
      scope: "scope",
      idToken: "id_token",
      sessionState: "session_state",
      password: "password",
    },
  };
}

function userOptions(): BetterAuthOptions["user"] {
  return {
    modelName: "User",
    additionalFields: {
      roleId: {
        type: "string",
        required: false,
        input: false,
        returned: false,
      },
    },
  };
}

/** New accounts always start as subscribers, and the email is normalized before it is stored. */
function databaseHooks(): BetterAuthOptions["databaseHooks"] {
  return {
    user: {
      create: {
        before: async (user) => {
          limitAccountCreation();
          const email = emailSchema.safeParse(user.email);

          if (!email.success) {
            throw new APIError("BAD_REQUEST", {
              code: "INVALID_EMAIL",
              message: "Invalid email",
            });
          }

          const role = await prisma.role.findUniqueOrThrow({
            where: { name: "SUBSCRIBER" },
            select: { id: true },
          });

          return { data: { email: email.data, roleId: role.id } };
        },
      },
    },
  };
}

export type AppAuth = ReturnType<typeof createAuth>;

export async function getAuth(): Promise<AppAuth> {
  return createAuth(await readOAuthProviderRows());
}

export async function getOperationalOAuthProviders() {
  return operationalProviderNames(await readOAuthProviderRows());
}

async function readRoleName(userId: string): Promise<RoleName | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: { select: { name: true } }, roleId: true },
  });

  const name = user?.role?.name ?? null;

  return isRole(name) ? name : null;
}

/**
 * Ensures the user has a role set in the DB.
 * Roleless users receive SUBSCRIBER, independently of administrative defaults.
 *
 * Note: assumes Role rows are seeded (ADMIN/EDITOR/AUTHOR/SUBSCRIBER).
 */
async function ensureDefaultRole(userId: string): Promise<RoleName | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { roleId: true },
  });

  if (!user) {
    return null;
  }

  if (user.roleId) {
    return readRoleName(userId);
  }

  const role = await prisma.role.findUniqueOrThrow({
    where: { name: "SUBSCRIBER" },
    select: { id: true },
  });
  // Do not overwrite a concurrent explicit administrative role assignment.
  await prisma.user.updateMany({
    where: { id: userId, roleId: null },
    data: { roleId: role.id },
  });

  return readRoleName(userId);
}

/**
 * Reads the user's role name from DB.
 * Use ensureDefaultRole() if you want to guarantee a default role exists.
 */
export async function getUserRole(
  userId?: string | null,
): Promise<RoleName | null> {
  if (!userId) {
    return null;
  }

  return readRoleName(userId);
}

export async function getSession(requestHeaders?: Headers) {
  const header = requestHeaders ?? (await headers());
  const auth = await getAuth();

  return auth.api.getSession({ headers: header });
}

type BaseSession = Awaited<ReturnType<typeof getSession>>;
type BaseUser = NonNullable<BaseSession>["user"];

export type SessionWithRole =
  | (NonNullable<BaseSession> & {
      user: NonNullable<BaseUser> & { role: RoleName | null };
    })
  | null;

/**
 * Cached per request.
 * Returns the session plus user.role (from DB).
 * Better Auth's session payload does not include DB relations by default.
 */
export async function getRequestSessionWithRole(
  requestHeaders?: Headers,
): Promise<SessionWithRole> {
  const session = await getSession(requestHeaders);
  const userId = session?.user?.id;

  if (!userId) {
    return null;
  }

  const role = await ensureDefaultRole(userId);

  return {
    ...session,
    user: {
      ...session.user!,
      role,
    },
  };
}

export const getSessionWithRole = cache(() => getRequestSessionWithRole());

export function hasAnyRole(
  role: RoleName | null | undefined,
  allowed: readonly RoleName[],
): role is RoleName {
  return !!role && allowed.includes(role);
}

type HandlerCtx<P extends Record<string, string> = Record<string, string>> = {
  params: P;
};

type RawHandlerCtx<P extends Record<string, string> = Record<string, string>> =
  {
    params: P | Promise<P>;
  };

export type Authed = {
  session: NonNullable<Awaited<ReturnType<typeof getSessionWithRole>>>;
  roleName: RoleName;
};

export function withAuth<
  P extends Record<string, string> = Record<string, string>,
>(
  allowed: RoleName[],
  handler: (
    req: Request,
    ctx: HandlerCtx<P>,
    auth: Authed,
  ) => Promise<Response> | Response,
  mutationLimit?: MutationLimit,
  streamingContentType?: string,
) {
  return withRequestLogging(
    "protected",
    async (req: Request, ctx: RawHandlerCtx<P>) => {
      // HTTP adapters can represent a bodyless DELETE as an empty stream.
      // Validate its actual body after the bounded read, retaining the Origin gate.
      const rejection = requireTrustedMutation(req, {
        bodyReadPending: req.method === "DELETE",
        contentType: streamingContentType,
      });

      if (rejection) {
        return rejection;
      }

      const params = await ctx.params;
      const access = await authorizeRequest(req, allowed, mutationLimit);

      if ("response" in access) {
        return access.response;
      }

      if (streamingContentType) {
        return handler(req, { params }, access);
      }

      const bounded = await readBoundedMutationRequest(req);

      if (bounded.response) {
        return bounded.response;
      }

      const target = bounded.request ?? req;
      const bodyRejection = requireTrustedMutation(target);

      if (bodyRejection) {
        return bodyRejection;
      }

      return handler(target, { params }, access);
    },
  );
}

/** A session must exist, hold an allowed role, and pass the mutation limit before any body is read. */
async function authorizeRequest(
  req: Request,
  allowed: RoleName[],
  mutationLimit: MutationLimit | undefined,
): Promise<Authed | { response: Response }> {
  const session = await getSessionWithRole();

  if (!session?.user?.id) {
    return { response: unauthorized() };
  }

  const role = session.user.role;

  if (!hasAnyRole(role, allowed)) {
    return { response: forbid() };
  }

  if (mutationLimit && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const throttled = limitMutation(session.user.id, mutationLimit);

    if (throttled) {
      return { response: throttled };
    }
  }

  return { session, roleName: role };
}
