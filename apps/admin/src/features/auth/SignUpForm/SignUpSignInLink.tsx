import Link from "next/link";

import type { AdminTranslate } from "@/lib/i18n/messages";

type SignUpSignInLinkProps = {
  callbackURL: string;
  translate: AdminTranslate;
};

// For people who already have an account; keeps the return destination.
export function SignUpSignInLink({
  callbackURL,
  translate,
}: SignUpSignInLinkProps) {
  return (
    <p className="text-sm text-center">
      {translate("auth.hasAccount")}{" "}
      <Link
        className="underline decoration-transparent hover:decoration-current focus-visible:decoration-current"
        href={`/auth/sign-in?callbackUrl=${encodeURIComponent(callbackURL)}`}
      >
        {translate("auth.signIn")}
      </Link>
    </p>
  );
}
