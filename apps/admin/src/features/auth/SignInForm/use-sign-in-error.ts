import { useState } from "react";

import { mapNextAuthError } from "../utils/errorMap";

import type { AdminMessageKey } from "@/lib/i18n/messages";

// A failure redirected back from the auth provider is shown once it arrives in the URL.
export function useSignInError(errorParam: string | null) {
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

  return { err, setErr };
}
