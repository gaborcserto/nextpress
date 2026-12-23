import { useRef, useState } from "react";

import type { AdminMessageKey } from "@/lib/i18n/messages";

// Shared screen feedback: announcements for assistive technology, errors, and the
// element to focus after a keyboard-driven change re-renders the list.
export function useMenuFeedback() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState<AdminMessageKey | "">("");
  const focusRef = useRef<string | null>(null);

  function requestFocus(elementId: string) {
    focusRef.current = elementId;
  }

  function focusRequested() {
    const elementId = focusRef.current;

    if (elementId) {
      document.getElementById(elementId)?.focus();
      focusRef.current = null;
    }
  }

  return {
    message,
    setMessage,
    error,
    setError,
    requestFocus,
    focusRequested,
  };
}

export type MenuFeedback = ReturnType<typeof useMenuFeedback>;
