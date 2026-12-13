"use client";

import {
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
} from "@nextpress/shared/auth-policy";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useCallback, useRef, type FormEvent } from "react";
import { FaUserAlt } from "react-icons/fa";

import { signIn, signUp } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { EmailField, PasswordField } from "@/ui/components";
import { Alert, Input } from "@/ui/primitives";
import { AuthShell } from "@/ui/shell";
import { showToast } from "@/ui/utils";

import { AuthSubmitButton } from "../AuthSubmitButton";
import { signUpSchema, type SignUpFormValues } from "./SignUpForm.validation";
import { OAuthProviderRow, type Provider } from "../OAuthProviderRow";
import {
  fieldErrorsFromIssues,
  type AuthFieldIssue,
} from "../utils/fieldErrors";
import { safeCallbackUrl } from "../utils/safeCallbackUrl";

import type { AdminMessageKey } from "@/lib/i18n/messages";

type SignUpFormProps = {
  providers: Provider[];
};

export function SignUpForm({ providers }: SignUpFormProps) {
  const translate = useTranslations();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof SignUpFormValues, AuthFieldIssue>>
  >({});
  const [formError, setFormError] = useState<AdminMessageKey | null>(null);
  const submissionLock = useRef(false);

  const router = useRouter();
  const params = useSearchParams();

  const callbackURL =
    safeCallbackUrl(params.get("callbackUrl") || params.get("redirectTo")) ||
    "/";

  const oauth = useCallback(
    async (provider: Provider) => {
      await signIn.social({ provider, callbackURL });
    },
    [callbackURL],
  );

  const onSubmitAction = async (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();

    if (submissionLock.current) {
      return;
    }

    setFieldErrors({});
    setFormError(null);

    const parsed = signUpSchema.safeParse({ email, password, name });

    if (!parsed.success) {
      setFieldErrors(fieldErrorsFromIssues(parsed.error.issues, { password }));

      return;
    }

    submissionLock.current = true;
    setLoading(true);

    try {
      const safeName = name.trim() || email.split("@")[0];

      const { error } = await signUp.email({
        email: email.trim().toLowerCase(),
        password,
        name: safeName,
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
  };

  return (
    <AuthShell
      title={translate("auth.createAccount")}
      description={translate("auth.signUpDescription")}
      icon={<FaUserAlt size={20} />}
      asForm
      onSubmitAction={onSubmitAction}
    >
      <Alert status="error" message={formError ? translate(formError) : null} />

      {providers.length ? (
        <OAuthProviderRow
          onProviderAction={oauth}
          providers={providers}
          compact
        />
      ) : null}

      {providers.length ? (
        <div className="my-4">
          <div className="admin-divider text-xs text-(--text-muted)">
            {translate("auth.or")}
          </div>
        </div>
      ) : null}

      <div className="space-y-4">
        <fieldset disabled={loading} className="contents">
          <Input
            id="signup-name"
            name="name"
            label={translate("general.fields.name")}
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setFormError(null);
              setFieldErrors((current) => ({ ...current, name: undefined }));
            }}
            fullWidth
            rounded="lg"
            color="neutral"
            autoComplete="name"
            minLength={2}
            maxLength={64}
            error={
              fieldErrors.name &&
              translate(fieldErrors.name.key, fieldErrors.name.values)
            }
          />

          <EmailField
            id="signup-email"
            name="email"
            label={translate("general.fields.email")}
            value={email}
            onChangeAction={(value) => {
              setEmail(value);
              setFormError(null);
              setFieldErrors((current) => ({ ...current, email: undefined }));
            }}
            fullWidth
            rounded="lg"
            color="neutral"
            autoComplete="email"
            required
            error={
              fieldErrors.email &&
              translate(fieldErrors.email.key, fieldErrors.email.values)
            }
          />

          <PasswordField
            id="signup-password"
            name="password"
            label={translate("auth.password")}
            value={password}
            onChangeAction={(value) => {
              setPassword(value);
              setFormError(null);
              setFieldErrors((current) => ({
                ...current,
                password: undefined,
              }));
            }}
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

          <AuthSubmitButton type="submit" loading={loading} disabled={loading}>
            {translate("auth.signUp")}
          </AuthSubmitButton>

          <p className="text-sm text-center">
            {translate("auth.hasAccount")}{" "}
            <Link
              className="underline decoration-transparent hover:decoration-current focus-visible:decoration-current"
              href={`/auth/sign-in?callbackUrl=${encodeURIComponent(callbackURL)}`}
            >
              {translate("auth.signIn")}
            </Link>
          </p>
        </fieldset>
      </div>
    </AuthShell>
  );
}
