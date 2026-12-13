"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { FaUserAlt } from "react-icons/fa";

import { requestPasswordReset } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { EmailField } from "@/ui/components";
import { Alert } from "@/ui/primitives";
import { AuthShell } from "@/ui/shell";

import { AuthSubmitButton } from "../AuthSubmitButton";
import { forgotPasswordSchema } from "./ForgotPasswordForm.validation";
import {
  fieldErrorsFromIssues,
  type AuthFieldIssue,
} from "../utils/fieldErrors";

import type { AdminMessageKey } from "@/lib/i18n/messages";

export function ForgotPasswordForm() {
  const translate = useTranslations();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [fieldError, setFieldError] = useState<AuthFieldIssue | undefined>();
  const [formError, setFormError] = useState<AdminMessageKey | null>(null);
  const submissionLock = useRef(false);

  const onSubmitAction = async (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();

    if (submissionLock.current || sent) {
      return;
    }

    const parsed = forgotPasswordSchema.safeParse({ email });

    if (!parsed.success) {
      setFieldError(fieldErrorsFromIssues(parsed.error.issues).email);

      return;
    }

    submissionLock.current = true;
    setLoading(true);
    setFormError(null);

    try {
      const { error } = await requestPasswordReset({
        email: parsed.data.email,
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });

      if (error) {
        setFormError("auth.recoveryFailed");

        return;
      }

      setSent(true);
    } catch {
      setFormError("auth.recoveryFailed");
    } finally {
      submissionLock.current = false;
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={translate("auth.forgotPassword")}
      description={translate("auth.recoveryUnavailable")}
      icon={<FaUserAlt size={20} />}
      asForm
      onSubmitAction={onSubmitAction}
    >
      <Alert status="error" message={formError ? translate(formError) : null} />
      <div className="space-y-4">
        <fieldset disabled={loading || sent} className="contents">
          <EmailField
            id="forgot-email"
            name="email"
            label={translate("general.fields.email")}
            value={email}
            onChangeAction={(value) => {
              setEmail(value);
              setFieldError(undefined);
            }}
            fullWidth
            rounded="lg"
            color="neutral"
            autoComplete="email"
            required
            error={fieldError && translate(fieldError.key, fieldError.values)}
          />

          <AuthSubmitButton
            type="submit"
            loading={loading}
            disabled={loading || sent}
          >
            {translate("auth.sendResetLink")}
          </AuthSubmitButton>

          {sent && (
            <Alert status="info" message={translate("auth.checkInbox")} />
          )}

          <p className="text-sm text-center">
            <Link
              className="underline decoration-transparent hover:decoration-current focus-visible:decoration-current"
              href="/auth/sign-in"
            >
              {translate("auth.backToSignIn")}
            </Link>
          </p>
        </fieldset>
      </div>
    </AuthShell>
  );
}
