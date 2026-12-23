"use client";

import { usePathname } from "next/navigation";
import { useId, useRef, useState } from "react";

import { useLocale, useTranslations } from "@/lib/i18n/client";

import styles from "./HeaderSearch.module.css";
import { HeaderSearchForm } from "./HeaderSearchForm";
import { HeaderSearchTrigger } from "./HeaderSearchTrigger";
import { useSearchDisclosure } from "./use-search-disclosure";
import { useSearchSubmit } from "./use-search-submit";

import type { FocusEvent, KeyboardEvent } from "react";

// Focus moving to something outside the search closes it.
function closeWhenLeaving(
  event: FocusEvent<HTMLDivElement>,
  close: () => void,
) {
  if (!event.currentTarget.contains(event.relatedTarget)) {
    close();
  }
}

// Escape closes an open panel and returns focus to its trigger.
function closeOnEscape(
  event: KeyboardEvent<HTMLDivElement>,
  {
    open,
    close,
    returnFocus,
  }: { open: boolean; close: () => void; returnFocus: () => void },
) {
  if (event.key === "Escape" && open) {
    event.preventDefault();
    event.stopPropagation();
    close();
    returnFocus();
  }
}

export function HeaderSearch({ className }: { className?: string }) {
  const text = useTranslations("search");
  const locale = useLocale();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const { desktop, open, setOpen } = useSearchDisclosure({
    pathname,
    container,
    trigger,
    input,
  });
  const submit = useSearchSubmit({ locale, container, input, setOpen });

  return (
    <div
      ref={container}
      className={[styles.search, className].filter(Boolean).join(" ")}
      data-open={open}
      onBlur={(event) => closeWhenLeaving(event, () => setOpen(false))}
      onKeyDown={(event) =>
        closeOnEscape(event, {
          open,
          close: () => setOpen(false),
          returnFocus: () => trigger.current?.focus(),
        })
      }
    >
      <HeaderSearchTrigger
        triggerRef={trigger}
        label={text("label")}
        open={open}
        controlsId={id}
        onToggle={() => setOpen(!open)}
      />
      <HeaderSearchForm
        id={id}
        locale={locale}
        hidden={desktop && !open}
        query={query}
        onQueryChange={setQuery}
        onClear={() => {
          setQuery("");
          input.current?.focus();
        }}
        onSubmit={submit}
        inputRef={input}
        label={text("label")}
        placeholder={text("placeholder")}
        clearLabel={text("clear")}
      />
    </div>
  );
}
