import { useRouter } from "next/navigation";

import { localizedHref } from "@/lib/i18n/routing";

import type { FormEvent, RefObject } from "react";

import type { useLocale } from "@/lib/i18n/client";

type SubmitOptions = {
  locale: ReturnType<typeof useLocale>;
  container: RefObject<HTMLDivElement | null>;
  input: RefObject<HTMLInputElement | null>;
  setOpen: (open: boolean) => void;
};

// An empty query keeps focus in the field; otherwise the search page opens and focus returns to the menu.
export function useSearchSubmit({
  locale,
  container,
  input,
  setOpen,
}: SubmitOptions) {
  const router = useRouter();

  return function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submittedQuery = input.current?.value.trim() ?? "";

    if (!submittedQuery) {
      input.current?.focus();

      return;
    }

    container.current
      ?.closest("nav")
      ?.previousElementSibling?.querySelector<HTMLButtonElement>("button")
      ?.focus();
    router.push(
      localizedHref(
        `/search?${new URLSearchParams({ q: submittedQuery.replace(/\s+/g, " ") })}`,
        locale,
      ),
    );
    setOpen(false);
  };
}
