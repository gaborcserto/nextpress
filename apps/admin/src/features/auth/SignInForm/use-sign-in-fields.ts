import { useState } from "react";

import { type SignInFormValues } from "./SignInForm.validation";

import type { useRememberedEmail } from "./use-remembered-email";
import type { AuthFieldIssue } from "../utils/fieldErrors";

type FieldsOptions = {
  remembered: ReturnType<typeof useRememberedEmail>;
  clearError: () => void;
};

// The two credential inputs. A field edit clears its own error and any form-level error;
// unticking "remember" keeps the typed email in the field and forgets it in storage.
export function useSignInFields({ remembered, clearError }: FieldsOptions) {
  const [fields, setFields] = useState<Partial<SignInFormValues>>({});
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof SignInFormValues, AuthFieldIssue>>
  >({});
  const values: SignInFormValues = {
    email: fields.email ?? remembered.rememberedEmail ?? "",
    password: fields.password ?? "",
  };

  const updateField = (field: keyof SignInFormValues, value: string) => {
    setFields((current) => ({ ...current, [field]: value }));
    clearError();
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const handleRememberEmailChange = (checked: boolean) => {
    remembered.setRememberOverride(checked);

    if (!checked) {
      setFields((current) => ({ ...current, email: values.email }));
      remembered.forget();
    }
  };

  return {
    values,
    fieldErrors,
    setFieldErrors,
    updateField,
    handleRememberEmailChange,
  };
}
