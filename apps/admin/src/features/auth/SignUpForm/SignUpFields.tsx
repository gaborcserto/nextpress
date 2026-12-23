import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "@nextpress/shared/auth-policy";

import { EmailField, PasswordField } from "@/ui/components";
import { Input } from "@/ui/primitives";

import { fieldIssueMessage, type AuthFieldIssue } from "../utils/fieldErrors";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { SignUpFormValues } from "./SignUpForm.validation";

type SignUpFieldsProps = {
  values: SignUpFormValues;
  fieldErrors: Partial<Record<keyof SignUpFormValues, AuthFieldIssue>>;
  onChange: (field: keyof SignUpFormValues, value: string) => void;
  translate: AdminTranslate;
};

// Name, email and password. A name is optional; the email is required.
export function SignUpFields({
  values,
  fieldErrors,
  onChange,
  translate,
}: SignUpFieldsProps) {
  return (
    <>
      <Input
        id="signup-name"
        name="name"
        label={translate("general.fields.name")}
        type="text"
        value={values.name ?? ""}
        onChange={(event) => onChange("name", event.target.value)}
        fullWidth
        rounded="lg"
        color="neutral"
        autoComplete="name"
        minLength={2}
        maxLength={64}
        error={fieldIssueMessage(fieldErrors.name, translate)}
      />
      <EmailField
        id="signup-email"
        name="email"
        label={translate("general.fields.email")}
        value={values.email}
        onChangeAction={(value) => onChange("email", value)}
        fullWidth
        rounded="lg"
        color="neutral"
        autoComplete="email"
        required
        error={fieldIssueMessage(fieldErrors.email, translate)}
      />
      <PasswordField
        id="signup-password"
        name="password"
        label={translate("auth.password")}
        value={values.password}
        onChangeAction={(value) => onChange("password", value)}
        fullWidth
        rounded="lg"
        color="neutral"
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD_LENGTH}
        maxLength={MAX_PASSWORD_LENGTH}
        error={fieldIssueMessage(fieldErrors.password, translate)}
      />
    </>
  );
}
