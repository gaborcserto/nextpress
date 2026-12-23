import Link from "next/link";

import type { AdminTranslate } from "@/lib/i18n/messages";

type SignUpPromptProps = {
  translate: AdminTranslate;
};

// Points people without an account to registration.
export function SignUpPrompt({ translate }: SignUpPromptProps) {
  return (
    <p className="mt-4 text-center text-sm text-(--text-muted)">
      {translate("auth.noAccount")}{" "}
      <Link
        href="/auth/sign-up"
        className="font-semibold text-(--accent-text) underline"
      >
        {translate("auth.signUpLink")}
      </Link>
    </p>
  );
}
