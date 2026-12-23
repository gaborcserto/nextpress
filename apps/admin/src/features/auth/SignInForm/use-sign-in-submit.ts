import {
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react";

import { signIn } from "@/lib/auth/auth-client";

import { signInSchema, type SignInFormValues } from "./SignInForm.validation";
import {
  fieldErrorsFromIssues,
  type AuthFieldIssue,
} from "../utils/fieldErrors";

import type { AdminMessageKey } from "@/lib/i18n/messages";

type SubmitOptions = {
  values: SignInFormValues;
  setFieldErrors: Dispatch<
    SetStateAction<Partial<Record<keyof SignInFormValues, AuthFieldIssue>>>
  >;
  callbackURL: string;
  setErr: (message: AdminMessageKey | null) => void;
  persistEmail: (email: string) => void;
  onSignedIn: (callbackURL: string) => void;
};

function signInErrorMessage(status?: number, code?: string): AdminMessageKey {
  if (status === 429 || code === "TOO_MANY_REQUESTS") {
    return "auth.tooManyAttempts";
  }

  if (status === 401 || code === "INVALID_EMAIL_OR_PASSWORD") {
    return "auth.invalidCredentials";
  }

  return "auth.signInFailed";
}

// Validates locally, then signs in. A second submit is ignored while one is in flight.
export function useSignInSubmit({
  values,
  setFieldErrors,
  callbackURL,
  setErr,
  persistEmail,
  onSignedIn,
}: SubmitOptions) {
  const [loading, setLoading] = useState(false);
  const submissionLock = useRef(false);

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();

    if (submissionLock.current) {
      return;
    }

    setErr(null);
    setFieldErrors({});

    const result = signInSchema.safeParse(values);

    if (!result.success) {
      setFieldErrors(fieldErrorsFromIssues(result.error.issues));

      return;
    }

    submissionLock.current = true;
    setLoading(true);

    try {
      const { error } = await signIn.email({
        email: values.email.trim().toLowerCase(),
        password: values.password,
        callbackURL,
      });

      if (error) {
        setErr(signInErrorMessage(error.status, error.code));

        return;
      }

      persistEmail(result.data.email.trim().toLowerCase());
      onSignedIn(callbackURL);
    } catch {
      setErr("auth.signInNetwork");
    } finally {
      submissionLock.current = false;
      setLoading(false);
    }
  }

  return { loading, submit };
}
