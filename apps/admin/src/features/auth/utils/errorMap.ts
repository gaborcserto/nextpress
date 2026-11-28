import type { AdminMessageKey } from "@/lib/i18n/messages";

export function mapNextAuthError(code?: string | null): AdminMessageKey | null {
  if (!code) {
    return null;
  }

  const map: Record<string, AdminMessageKey> = {
    OAuthSignin: "auth.oauthSignInFailed",
    OAuthCallback: "auth.oauthCallbackFailed",
    OAuthAccountNotLinked: "auth.accountNotLinked",
    CredentialsSignin: "auth.invalidCredentials",
    AccessDenied: "auth.accessDenied",
    default: "auth.callbackFailed",
  };

  return Object.hasOwn(map, code) ? map[code] : map.default;
}
