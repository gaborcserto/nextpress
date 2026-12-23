"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FaUserAlt } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Alert } from "@/ui/primitives";
import { AuthShell } from "@/ui/shell";

import { AuthSubmitButton } from "../AuthSubmitButton";
import { type Provider } from "../OAuthProviderRow";
import { SignUpFields } from "./SignUpFields";
import { SignUpProviderSection } from "./SignUpProviderSection";
import { SignUpSignInLink } from "./SignUpSignInLink";
import { useSignUpFields } from "./use-sign-up-fields";
import { useSignUpSubmit } from "./use-sign-up-submit";
import { safeCallbackUrl } from "../utils/safeCallbackUrl";

type SignUpFormProps = {
  providers: Provider[];
};

// Account creation with optional social sign-up; on success the user continues to sign-in.
export function SignUpForm({ providers }: SignUpFormProps) {
  const translate = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const callbackURL =
    safeCallbackUrl(params.get("callbackUrl") || params.get("redirectTo")) ||
    "/";

  const fields = useSignUpFields();
  const submit = useSignUpSubmit({
    values: fields.values,
    callbackURL,
    router,
    setFieldErrors: fields.setFieldErrors,
    setFormError: fields.setFormError,
  });

  return (
    <AuthShell
      title={translate("auth.createAccount")}
      description={translate("auth.signUpDescription")}
      icon={<FaUserAlt size={20} />}
      asForm
      onSubmitAction={submit.submit}
    >
      <Alert
        status="error"
        message={fields.formError ? translate(fields.formError) : null}
      />
      <SignUpProviderSection
        providers={providers}
        callbackURL={callbackURL}
        translate={translate}
      />
      <div className="space-y-4">
        <fieldset disabled={submit.loading} className="contents">
          <SignUpFields
            values={fields.values}
            fieldErrors={fields.fieldErrors}
            onChange={fields.updateField}
            translate={translate}
          />
          <AuthSubmitButton
            type="submit"
            loading={submit.loading}
            disabled={submit.loading}
          >
            {translate("auth.signUp")}
          </AuthSubmitButton>
          <SignUpSignInLink callbackURL={callbackURL} translate={translate} />
        </fieldset>
      </div>
    </AuthShell>
  );
}
