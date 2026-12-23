"use client";

import { useRouter, useSearchParams } from "next/navigation";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Alert } from "@/ui/primitives";
import { AuthShell } from "@/ui/shell/AuthShell";

import { AuthSubmitButton } from "../AuthSubmitButton";
import { type Provider } from "../OAuthProviderRow";
import { SignInFormFooter } from "./components/SignInFormFooter";
import { SignInCredentialFields } from "./SignInCredentialFields";
import { SignInProviderSection } from "./SignInProviderSection";
import { SignUpPrompt } from "./SignUpPrompt";
import { useRememberedEmail } from "./use-remembered-email";
import { useSignInError } from "./use-sign-in-error";
import { useSignInFields } from "./use-sign-in-fields";
import { useSignInSubmit } from "./use-sign-in-submit";
import { safeCallbackUrl } from "../utils/safeCallbackUrl";

type SignInFormProps = {
  providers: Provider[];
};

// Email and password sign-in, with optional remembered email and social providers.
export default function SignInForm({ providers }: SignInFormProps) {
  const translate = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const remembered = useRememberedEmail();
  const { err, setErr } = useSignInError(params.get("error"));
  const fields = useSignInFields({
    remembered,
    clearError: () => setErr(null),
  });
  const callbackURL =
    safeCallbackUrl(params.get("callbackUrl") || params.get("redirectTo")) ||
    "/";

  const submit = useSignInSubmit({
    values: fields.values,
    setFieldErrors: fields.setFieldErrors,
    callbackURL,
    setErr,
    persistEmail: remembered.persist,
    onSignedIn: (next) => router.push(next),
  });

  return (
    <AuthShell
      title={translate("auth.signIn")}
      description={translate("auth.signInDescription")}
      asForm
      onSubmitAction={submit.submit}
    >
      <Alert status="error" message={err ? translate(err) : null} />

      <fieldset disabled={submit.loading} className="grid min-w-0 gap-4">
        <SignInCredentialFields
          values={fields.values}
          fieldErrors={fields.fieldErrors}
          onChange={fields.updateField}
          translate={translate}
        />
        <SignInFormFooter
          rememberEmail={remembered.rememberEmail}
          onRememberEmailChangeAction={fields.handleRememberEmailChange}
        />
        <AuthSubmitButton
          type="submit"
          loading={submit.loading}
          disabled={submit.loading}
        >
          {translate("auth.signIn")}
        </AuthSubmitButton>
      </fieldset>
      <SignInProviderSection
        providers={providers}
        callbackURL={callbackURL}
        translate={translate}
      />
      <SignUpPrompt translate={translate} />
    </AuthShell>
  );
}
