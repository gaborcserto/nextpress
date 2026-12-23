import { useState } from "react";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type { SignUpFormValues } from "./SignUpForm.validation";
import type { AuthFieldIssue } from "../utils/fieldErrors";

// The sign-up inputs, their field-level issues and the form-level message. Editing a field
// clears that field's issue and any form-level message.
export function useSignUpFields() {
  const [values, setValues] = useState<SignUpFormValues>({
    email: "",
    password: "",
    name: "",
  });
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof SignUpFormValues, AuthFieldIssue>>
  >({});
  const [formError, setFormError] = useState<AdminMessageKey | null>(null);

  const updateField = (field: keyof SignUpFormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setFormError(null);
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  return {
    values,
    fieldErrors,
    setFieldErrors,
    formError,
    setFormError,
    updateField,
  };
}
