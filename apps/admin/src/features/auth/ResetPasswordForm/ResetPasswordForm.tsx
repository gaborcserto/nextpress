import {
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
} from "@nextpress/shared/auth-policy";
import Link from "next/link";
import { FaUserAlt } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { PasswordField } from "@/ui/components";
import { Alert } from "@/ui/primitives";
import { AuthShell } from "@/ui/shell";

import { AuthSubmitButton } from "../AuthSubmitButton";
import {
  useResetPassword,
  type ResetPasswordState,
} from "./use-reset-password";

export function ResetPasswordForm({ token }: { token: string }) {
  const translate = useTranslations();
  const reset = useResetPassword(token);

  if (!token) {
    return <MissingResetToken />;
  }

  return (
    <AuthShell
      title={translate("auth.resetPassword")}
      description={translate("auth.contactAdmin")}
      icon={<FaUserAlt size={20} />}
      asForm
      onSubmitAction={reset.submit}
    >
      <Alert
        status="error"
        message={reset.formError ? translate(reset.formError) : null}
      />

      <div className="space-y-4">
        <fieldset disabled={reset.loading || reset.done} className="contents">
          <ResetPasswordFields reset={reset} />

          <AuthSubmitButton
            type="submit"
            loading={reset.loading}
            disabled={reset.loading || reset.done}
          >
            {translate("auth.updatePassword")}
          </AuthSubmitButton>

          {reset.done && (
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

function ResetPasswordFields({ reset }: { reset: ResetPasswordState }) {
  const translate = useTranslations();
  const { fieldErrors } = reset;

  return (
    <>
      <PasswordField
        id="reset-password"
        name="password"
        label={translate("auth.newPassword")}
        value={reset.password}
        onChangeAction={reset.changePassword}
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
        value={reset.confirm}
        onChangeAction={reset.changeConfirm}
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
    </>
  );
}

/** Shown when the link carries no token; the user needs a fresh reset request. */
function MissingResetToken() {
  const translate = useTranslations();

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
