"use client";

import Link from "next/link";

import { useTranslations } from "@/lib/i18n/use-translations";

type SignInFormFooterProps = {
  rememberEmail: boolean;
  onRememberEmailChangeAction: (checked: boolean) => void;
};

export function SignInFormFooter({
  rememberEmail,
  onRememberEmailChangeAction,
}: SignInFormFooterProps) {
  const translate = useTranslations();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-1">
        <label className="label min-h-8 cursor-pointer gap-2 px-0 whitespace-normal">
          <input
            type="checkbox"
            className="checkbox checkbox-sm"
            checked={rememberEmail}
            onChange={(e) => onRememberEmailChangeAction(e.target.checked)}
          />
          <span className="label-text">{translate("auth.rememberEmail")}</span>
        </label>

        <Link
          href="/auth/forgot-password"
          className="underline decoration-transparent hover:decoration-current focus-visible:decoration-current"
        >
          {translate("auth.forgotPasswordQuestion")}
        </Link>
      </div>

      <p className="text-center text-sm text-(--text-muted)">
        {translate("auth.noAccount")}{" "}
        <Link
          href="/auth/sign-up"
          className="font-semibold text-(--accent-text) underline"
        >
          {translate("auth.signUpLink")}
        </Link>
      </p>
    </>
  );
}
