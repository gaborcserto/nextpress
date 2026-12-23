import { EmailField, PasswordField } from "@/ui/components";

import { fieldIssueMessage, type AuthFieldIssue } from "../utils/fieldErrors";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { SignInFormValues } from "./SignInForm.validation";

type SignInCredentialFieldsProps = {
  values: SignInFormValues;
  fieldErrors: Partial<Record<keyof SignInFormValues, AuthFieldIssue>>;
  onChange: (field: keyof SignInFormValues, value: string) => void;
  translate: AdminTranslate;
};

// The email and password inputs with their validation messages.
export function SignInCredentialFields({
  values,
  fieldErrors,
  onChange,
  translate,
}: SignInCredentialFieldsProps) {
  return (
    <>
      <EmailField
        id="signin-email"
        name="email"
        label={translate("general.fields.email")}
        value={values.email}
        onChangeAction={(value) => onChange("email", value)}
        fullWidth
        autoComplete="username"
        error={fieldIssueMessage(fieldErrors.email, translate)}
        required
      />
      <PasswordField
        id="signin-password"
        name="password"
        label={translate("auth.password")}
        value={values.password}
        onChangeAction={(value) => onChange("password", value)}
        fullWidth
        autoComplete="current-password"
        error={fieldIssueMessage(fieldErrors.password, translate)}
        required
        minLength={6}
      />
    </>
  );
}
