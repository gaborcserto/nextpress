import {
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react";

import { signUp } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

import { signUpSchema, type SignUpFormValues } from "./SignUpForm.validation";
import {
  fieldErrorsFromIssues,
  type AuthFieldIssue,
} from "../utils/fieldErrors";

import type { useRouter } from "next/navigation";

import type { AdminMessageKey } from "@/lib/i18n/messages";

type SubmitOptions = {
  values: SignUpFormValues;
  callbackURL: string;
  router: ReturnType<typeof useRouter>;
  setFieldErrors: Dispatch<
    SetStateAction<Partial<Record<keyof SignUpFormValues, AuthFieldIssue>>>
  >;
  setFormError: (message: AdminMessageKey | null) => void;
};

// Validates locally, creates the account, then hands over to sign-in. A repeated submit
// is ignored while one is in flight.
export function useSignUpSubmit({
  values,
  callbackURL,
  router,
  setFieldErrors,
  setFormError,
}: SubmitOptions) {
  const translate = useTranslations();
  const [loading, setLoading] = useState(false);
  const submissionLock = useRef(false);

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();

    if (submissionLock.current) {
      return;
    }

    setFieldErrors({});
    setFormError(null);

    const parsed = signUpSchema.safeParse(values);

    if (!parsed.success) {
      setFieldErrors(
        fieldErrorsFromIssues(parsed.error.issues, {
          password: values.password,
        }),
      );

      return;
    }

    submissionLock.current = true;
    setLoading(true);

    try {
      const { error } = await signUp.email({
        email: values.email.trim().toLowerCase(),
        password: values.password,
        name: (values.name ?? "").trim() || values.email.split("@")[0],
        callbackURL,
      });

      if (error) {
        setFormError("auth.signUpFailed");

        return;
      }

      showToast(translate("auth.registrationReceived"), "success");
      router.push(
        `/auth/sign-in?callbackUrl=${encodeURIComponent(callbackURL)}`,
      );
    } catch {
      setFormError("errors.network");
    } finally {
      submissionLock.current = false;
      setLoading(false);
    }
  }

  return { loading, submit };
}
