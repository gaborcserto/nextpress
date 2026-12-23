import { useRef, useState, type FormEvent } from "react";

import { requestPasswordReset } from "@/lib/auth/auth-client";

import { forgotPasswordSchema } from "./ForgotPasswordForm.validation";
import {
  fieldErrorsFromIssues,
  type AuthFieldIssue,
} from "../utils/fieldErrors";

import type { AdminMessageKey } from "@/lib/i18n/messages";

/** Sends the reset link once; the lock also covers the window before the request resolves. */
export function useForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [fieldError, setFieldError] = useState<AuthFieldIssue | undefined>();
  const [formError, setFormError] = useState<AdminMessageKey | null>(null);
  const submissionLock = useRef(false);

  const submit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();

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

  const changeEmail = (value: string) => {
    setEmail(value);
    setFieldError(undefined);
  };

  return {
    email,
    changeEmail,
    loading,
    sent,
    fieldError,
    formError,
    submit,
  };
}
