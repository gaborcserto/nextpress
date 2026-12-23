import Link from "next/link";
import { FaUserAlt } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { EmailField } from "@/ui/components";
import { Alert } from "@/ui/primitives";
import { AuthShell } from "@/ui/shell";

import { AuthSubmitButton } from "../AuthSubmitButton";
import { useForgotPassword } from "./use-forgot-password";

export function ForgotPasswordForm() {
  const translate = useTranslations();
  const { email, changeEmail, loading, sent, fieldError, formError, submit } =
    useForgotPassword();

  return (
    <AuthShell
      title={translate("auth.forgotPassword")}
      description={translate("auth.recoveryUnavailable")}
      icon={<FaUserAlt size={20} />}
      asForm
      onSubmitAction={submit}
    >
      <Alert status="error" message={formError ? translate(formError) : null} />
      <div className="space-y-4">
        <fieldset disabled={loading || sent} className="contents">
          <EmailField
            id="forgot-email"
            name="email"
            label={translate("general.fields.email")}
            value={email}
            onChangeAction={changeEmail}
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
