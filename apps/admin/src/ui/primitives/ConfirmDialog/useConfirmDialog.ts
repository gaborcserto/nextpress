import { useCallback, useRef, useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";

/**
 * Async actions must reject on failure. Selection is locked until they settle.
 * React 19 ignores state updates after unmount, so the hook needs no mounted guard.
 */
export function useConfirmDialog<TPayload = unknown>() {
  const translate = useTranslations("general");
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<TPayload | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const show = useCallback((nextPayload: TPayload) => {
    if (busy.current) {
      return;
    }

    setError(null);
    setPayload(nextPayload);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setPayload(null);
    setError(null);
  }, []);

  const hide = useCallback(() => {
    if (!busy.current) {
      close();
    }
  }, [close]);

  const run = async (action: (value: TPayload) => Promise<void>) => {
    if (busy.current || payload === null) {
      return;
    }

    busy.current = true;
    setPending(true);
    setError(null);

    try {
      await action(payload);
      close();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : translate("deleteFailed"),
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  return { open, payload, show, hide, run, pending, error };
}
