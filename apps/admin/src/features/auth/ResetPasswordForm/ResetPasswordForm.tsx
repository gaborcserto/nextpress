"use client";

import {
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
} from "@nextpress/shared/auth-policy";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { FaUserAlt } from "react-icons/fa";

import { resetPassword } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { PasswordField } from "@/ui/components";
import { Alert } from "@/ui/primitives";
import { AuthShell } from "@/ui/shell";

import { AuthSubmitButton } from "../AuthSubmitButton";
import { resetPasswordSchema } from "./ResetPasswordForm.validation";
import {
  fieldErrorsFromIssues,
  type AuthFieldIssue,
} from "../utils/fieldErrors";

import type { AdminMessageKey } from "@/lib/i18n/messages";

export function ResetPasswordForm({ token }: { token: string }) {
  const translate = useTranslations();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    password?: AuthFieldIssue;
    confirm?: AuthFieldIssue;
  }>({});
  const [formError, setFormError] = useState<AdminMessageKey | null>(null);
  const submissionLock = useRef(false);

  const onSubmitAction = async (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();

    if (submissionLock.current || done) {
      return;
    }

    setFieldErrors({});
    setFormError(null);

    const parsed = resetPasswordSchema.safeParse({ token, password, confirm });

    if (!parsed.success) {
      setFieldErrors(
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

  if (!token) {
    return (
      <AuthShell
        title={translate("auth.invalidResetLink")}
        description={translate("auth.missingToken")}
        icon={<FaUserAlt size={20} />}
      >
        <div className="mt-4 text-center">
          <Link
            className="underline decoration-transparent hover:decoration-current focus-visible:decoration-current"
            href="/auth/forgot-password"
          >
            {translate("auth.requestNewLink")}
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={translate("auth.resetPassword")}
      description={translate("auth.contactAdmin")}
      icon={<FaUserAlt size={20} />}
      asForm
      onSubmitAction={onSubmitAction}
    >
      <Alert status="error" message={formError ? translate(formError) : null} />

      <div className="space-y-4">
        <fieldset disabled={loading || done} className="contents">
          <PasswordField
            id="reset-password"
            name="password"
            label={translate("auth.newPassword")}
            value={password}
            onChangeAction={(value) => {
              setPassword(value);
              setFieldErrors((current) => ({
                ...current,
                password: undefined,
                confirm:
                  current.confirm?.key === "auth.passwordMismatch"
                    ? undefined
                    : current.confirm,
              }));
              setFormError(null);
            }}
            fullWidth
            rounded="lg"
            color="neutral"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            error={
              fieldErrors.password &&
              translate(fieldErrors.password.key, fieldErrors.password.values)
            }
          />

          <PasswordField
            id="reset-password-confirm"
            name="confirm"
            label={translate("auth.confirmPassword")}
            value={confirm}
            onChangeAction={(value) => {
              setConfirm(value);
              setFieldErrors((current) => ({ ...current, confirm: undefined }));
              setFormError(null);
            }}
            fullWidth
            rounded="lg"
            color="neutral"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            maxLength={MAX_PASSWORD_LENGTH}
            error={
              fieldErrors.confirm &&
              translate(fieldErrors.confirm.key, fieldErrors.confirm.values)
            }
          />

          <AuthSubmitButton
            type="submit"
            loading={loading}
            disabled={loading || done}
          >
            {translate("auth.updatePassword")}
          </AuthSubmitButton>

          {done && (
            <Alert
              status="success"
              message={translate("auth.passwordUpdated")}
            />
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
