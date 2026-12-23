import { IoClose, IoSearchOutline } from "react-icons/io5";

import styles from "./HeaderSearch.module.css";

import type { FormEvent, RefObject } from "react";

type HeaderSearchFormProps = {
  id: string;
  locale: string;
  hidden: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  onClear: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  label: string;
  placeholder: string;
  clearLabel: string;
};

// The search form: a native GET form that still submits through the router when scripts run.
export function HeaderSearchForm({
  id,
  locale,
  hidden,
  query,
  onQueryChange,
  onClear,
  onSubmit,
  inputRef,
  label,
  placeholder,
  clearLabel,
}: HeaderSearchFormProps) {
  return (
    <form
      id={id}
      role="search"
      aria-label={label}
      className={styles.field}
      inert={hidden}
      aria-hidden={hidden ? true : undefined}
      action={`/${locale}/search`}
      onSubmit={onSubmit}
    >
      <IoSearchOutline aria-hidden="true" />
      <input
        ref={inputRef}
        name="q"
        type="search"
        aria-label={label}
        placeholder={placeholder}
        maxLength={200}
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
      />
      {query && (
        <button
          type="button"
          className={styles.clear}
          aria-label={clearLabel}
          onClick={onClear}
        >
          <IoClose aria-hidden="true" />
        </button>
      )}
    </form>
  );
}
