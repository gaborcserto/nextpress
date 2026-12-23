import { useRef, useState, type FormEvent } from "react";

import { resetPassword } from "@/lib/auth/auth-client";

import { resetPasswordSchema } from "./ResetPasswordForm.validation";
import {
  fieldErrorsFromIssues,
  type AuthFieldIssue,
} from "../utils/fieldErrors";

import type { AdminMessageKey } from "@/lib/i18n/messages";

export function useResetPassword(token: string) {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<AdminMessageKey | null>(null);
  const fields = useResetFields(() => setFormError(null));
  const submissionLock = useRef(false);

  const submit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();

    if (submissionLock.current || done) {
      return;
    }

    fields.setFieldErrors({});
    setFormError(null);

    const { password, confirm } = fields;
    const parsed = resetPasswordSchema.safeParse({ token, password, confirm });

    if (!parsed.success) {
      fields.setFieldErrors(
        fieldErrorsFromIssues(parsed.error.issues, { password, confirm }),
      );

      return;
    }

    submissionLock.current = true;
    setLoading(true);

    try {
      const { error } = await resetPassword({
        token,
        newPassword: password,
      });

      if (error) {
        setFormError("auth.resetFailed");

        return;
      }

      setDone(true);
    } catch {
      setFormError("errors.network");
    } finally {
      submissionLock.current = false;
      setLoading(false);
    }
  };

  return {
    password: fields.password,
    confirm: fields.confirm,
    changePassword: fields.changePassword,
    changeConfirm: fields.changeConfirm,
    fieldErrors: fields.fieldErrors,
    loading,
    done,
    formError,
    submit,
  };
}

type ResetFieldErrors = {
  password?: AuthFieldIssue;
  confirm?: AuthFieldIssue;
};

/** Field values and their per-field messages; any edit clears the form-level error through `onEditAction`. */
function useResetFields(onEditAction: () => void) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ResetFieldErrors>({});

  // A new password invalidates a stale mismatch message on the confirmation field.
  const changePassword = (value: string) => {
    setPassword(value);
    setFieldErrors((current) => ({
      ...current,
      password: undefined,
      confirm:
        current.confirm?.key === "auth.passwordMismatch"
          ? undefined
          : current.confirm,
    }));
    onEditAction();
  };

  const changeConfirm = (value: string) => {
    setConfirm(value);
    setFieldErrors((current) => ({ ...current, confirm: undefined }));
    onEditAction();
  };

  return {
    password,
    confirm,
    fieldErrors,
    setFieldErrors,
    changePassword,
    changeConfirm,
  };
}

export type ResetPasswordState = ReturnType<typeof useResetPassword>;
