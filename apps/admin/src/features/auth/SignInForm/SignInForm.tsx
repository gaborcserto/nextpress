"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";

import { signIn } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { EmailField, PasswordField } from "@/ui/components";
import { Alert } from "@/ui/primitives";
import { AuthShell } from "@/ui/shell/AuthShell";

import { AuthSubmitButton } from "../AuthSubmitButton";
import { SignInFormFooter } from "./components/SignInFormFooter";
import { signInSchema, type SignInFormValues } from "./SignInForm.validation";
import { OAuthProviderRow, type Provider } from "../OAuthProviderRow";
import { mapNextAuthError } from "../utils/errorMap";
import {
  fieldErrorsFromIssues,
  type AuthFieldIssue,
} from "../utils/fieldErrors";
import { safeCallbackUrl } from "../utils/safeCallbackUrl";

import type { AdminMessageKey } from "@/lib/i18n/messages";

type SignInFormProps = {
  providers: Provider[];
};

const rememberedEmailKey = "nextpress.admin.remembered-email";

function subscribeToRememberedEmail(onChange: () => void) {
  window.addEventListener("storage", onChange);

  return () => window.removeEventListener("storage", onChange);
}

function readRememberedEmail() {
  try {
    const email = signInSchema.shape.email.safeParse(
      window.localStorage.getItem(rememberedEmailKey),
    );

    return email.success ? email.data : null;
  } catch {
    return null;
  }
}

function signInErrorMessage(status?: number, code?: string): AdminMessageKey {
  if (status === 429 || code === "TOO_MANY_REQUESTS") {
    return "auth.tooManyAttempts";
  }

  if (status === 401 || code === "INVALID_EMAIL_OR_PASSWORD") {
    return "auth.invalidCredentials";
  }

  return "auth.signInFailed";
}

export default function SignInForm({ providers }: SignInFormProps) {
  const translate = useTranslations();

  const rememberedEmail = useSyncExternalStore(
    subscribeToRememberedEmail,
    readRememberedEmail,
    () => null,
  );
  const [fields, setFields] = useState<Partial<SignInFormValues>>({});
  const form: SignInFormValues = {
    email: fields.email ?? rememberedEmail ?? "",
    password: fields.password ?? "",
  };
  const [rememberOverride, setRememberOverride] = useState<boolean | null>(
    null,
  );
  const rememberEmail = rememberOverride ?? rememberedEmail !== null;
  const [loading, setLoading] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof SignInFormValues, AuthFieldIssue>>
  >({});
  const submissionLock = useRef(false);

  const router = useRouter();
  const params = useSearchParams();

  const callbackURL =
    safeCallbackUrl(params.get("callbackUrl") || params.get("redirectTo")) ||
    "/";

  const errorParam = params.get("error");
  const [previousErrorParam, setPreviousErrorParam] = useState(errorParam);
  const [err, setErr] = useState<AdminMessageKey | null>(() =>
    errorParam ? mapNextAuthError(errorParam) : null,
  );

  if (previousErrorParam !== errorParam) {
    setPreviousErrorParam(errorParam);

    if (errorParam) {
      setErr(mapNextAuthError(errorParam));
    }
  }

  useEffect(() => {
    try {
      if (
        window.localStorage.getItem(rememberedEmailKey) !== null &&
        readRememberedEmail() === null
      ) {
        window.localStorage.removeItem(rememberedEmailKey);
      }
    } catch {
      // Browser storage can be unavailable; sign-in remains usable without it.
    }
  }, []);

  const onSubmitAction = async (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();

    if (submissionLock.current) {
      return;
    }

    setErr(null);
    setFieldErrors({});

    const result = signInSchema.safeParse(form);

    if (!result.success) {
      setFieldErrors(fieldErrorsFromIssues(result.error.issues));

      return;
    }

    submissionLock.current = true;
    setLoading(true);

    try {
      const { error } = await signIn.email({
        email: form.email.trim().toLowerCase(),
        password: form.password,
        callbackURL,
      });

      if (error) {
        setErr(signInErrorMessage(error.status, error.code));

        return;
      }

      try {
        if (rememberEmail) {
          window.localStorage.setItem(
            rememberedEmailKey,
            result.data.email.trim().toLowerCase(),
          );
        } else {
          window.localStorage.removeItem(rememberedEmailKey);
        }
      } catch {
        // Remembering email is optional and must not affect authentication.
      }

      router.push(callbackURL);
    } catch {
      setErr("auth.signInNetwork");
    } finally {
      submissionLock.current = false;
      setLoading(false);
    }
  };

  const oauth = async (provider: Provider) => {
    await signIn.social({ provider, callbackURL });
  };

  const updateField = (field: keyof SignInFormValues, value: string) => {
    setFields((current) => ({ ...current, [field]: value }));
    setErr(null);
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const handleRememberEmailChange = (checked: boolean) => {
    setRememberOverride(checked);

    if (!checked) {
      setFields((current) => ({ ...current, email: form.email }));

      try {
        window.localStorage.removeItem(rememberedEmailKey);
      } catch {
        // Continue sign-in if browser storage is unavailable.
      }
    }
  };

  return (
    <AuthShell
      title={translate("auth.signIn")}
      description={translate("auth.signInDescription")}
      asForm
      onSubmitAction={onSubmitAction}
    >
      <Alert status="error" message={err ? translate(err) : null} />

      <fieldset disabled={loading} className="grid min-w-0 gap-4">
        <EmailField
          id="signin-email"
          name="email"
          label={translate("general.fields.email")}
          value={form.email}
          onChangeAction={(value) => updateField("email", value)}
          fullWidth
          autoComplete="username"
          error={
            fieldErrors.email &&
            translate(fieldErrors.email.key, fieldErrors.email.values)
          }
          required
        />

        <PasswordField
          id="signin-password"
          name="password"
          label={translate("auth.password")}
          value={form.password}
          onChangeAction={(value) => updateField("password", value)}
          fullWidth
          autoComplete="current-password"
          error={
            fieldErrors.password &&
            translate(fieldErrors.password.key, fieldErrors.password.values)
          }
          required
          minLength={6}
        />

        <SignInFormFooter
          rememberEmail={rememberEmail}
          onRememberEmailChangeAction={handleRememberEmailChange}
        />

        <AuthSubmitButton type="submit" loading={loading} disabled={loading}>
          {translate("auth.signIn")}
        </AuthSubmitButton>
      </fieldset>
      {providers.length ? (
        <div className="mt-4">
          <div className="admin-divider mb-4 text-xs text-(--text-muted)">
            {translate("auth.or")}
          </div>
          <OAuthProviderRow
            onProviderAction={oauth}
            providers={providers}
            compact
          />
        </div>
      ) : null}
      <p className="mt-4 text-center text-sm text-(--text-muted)">
        {translate("auth.noAccount")}{" "}
        <Link
          href="/auth/sign-up"
          className="font-semibold text-(--accent-text) underline"
        >
          {translate("auth.signUpLink")}
        </Link>
      </p>
    </AuthShell>
  );
}
