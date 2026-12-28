import Link from "next/link";

import type { AdminTranslate } from "@/lib/i18n/messages";

// Better Auth refuses security operations on a session that is not recent. The notice explains that and offers
// the sign-in page, which returns to this profile. Nothing is signed out automatically.
export function ReauthNotice({ translate }: { translate: AdminTranslate }) {
  return (
    <p role="alert" className="text-sm text-(--status-warning-text)">
      {translate("profile.reauthRequired")}{" "}
      <Link
        href="/auth/sign-in?callbackUrl=%2Fadmin%2Fprofile"
        className="font-medium underline underline-offset-2"
      >
        {translate("profile.signInAgain")}
      </Link>
    </p>
  );
}

// Fetch errors from the auth client keep their code, so a stale session can be told apart from a failure.
export function isStaleSession(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "SESSION_NOT_FRESH"
  );
}

export function authFailure(error: unknown, message: string) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;

  return Object.assign(new Error(message), { code });
}
