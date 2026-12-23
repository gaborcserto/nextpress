import { useEffect, useState, useSyncExternalStore } from "react";

import { signInSchema } from "./SignInForm.validation";

// The storage key holds only the email address, never the password.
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

// The remember choice defaults to whether an email was stored, and the user can override it.
export function useRememberedEmail() {
  const rememberedEmail = useSyncExternalStore(
    subscribeToRememberedEmail,
    readRememberedEmail,
    () => null,
  );
  const [rememberOverride, setRememberOverride] = useState<boolean | null>(
    null,
  );
  const rememberEmail = rememberOverride ?? rememberedEmail !== null;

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

  // Remembering email is optional and must not affect authentication.
  function persist(email: string) {
    try {
      if (rememberEmail) {
        window.localStorage.setItem(rememberedEmailKey, email);
      } else {
        window.localStorage.removeItem(rememberedEmailKey);
      }
    } catch {
      // Remembering email is optional and must not affect authentication.
    }
  }

  function forget() {
    try {
      window.localStorage.removeItem(rememberedEmailKey);
    } catch {
      // Continue sign-in if browser storage is unavailable.
    }
  }

  return {
    rememberedEmail,
    rememberEmail,
    setRememberOverride,
    persist,
    forget,
  };
}
