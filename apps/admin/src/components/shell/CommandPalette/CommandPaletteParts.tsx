import { useId } from "react";
import { FaSearch } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { useModalDialog } from "@/ui/hooks/useModalDialog";

import styles from "./CommandPalette.module.css";
import {
  CommandPaletteResults,
  type PaletteCommand,
} from "./CommandPaletteResults";

import type { KeyboardEvent } from "react";

import type { ContentMatch } from "./use-content-matches";

/** The button that opens the palette from the top bar, with its shortcut hint. */
export function CommandPaletteTrigger({
  onOpenAction,
}: {
  onOpenAction: () => void;
}) {
  const translate = useTranslations();

  return (
    <button
      type="button"
      className={styles.trigger}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      onClick={onOpenAction}
    >
      <FaSearch aria-hidden="true" className={styles.triggerIcon} />
      <span className={styles.triggerLabel}>
        {translate("general.searchOrJump")}
      </span>
      <kbd className={styles.shortcut} aria-hidden="true">
        Ctrl K
      </kbd>
    </button>
  );
}

/** The search field that filters commands and content as the user types. */
function CommandPaletteSearch({
  inputId,
  resultsId,
  query,
  onQueryChangeAction,
  onKeyDownAction,
}: {
  inputId: string;
  resultsId: string;
  query: string;
  onQueryChangeAction: (query: string) => void;
  onKeyDownAction: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const translate = useTranslations();

  return (
    <>
      <label htmlFor={inputId} className="sr-only">
        {translate("general.searchOrJumpPlaceholder")}
      </label>
      <input
        id={inputId}
        type="search"
        autoComplete="off"
        className={`input ${styles.input}`}
        placeholder={translate("general.searchOrJumpPlaceholder")}
        aria-controls={resultsId}
        value={query}
        onChange={(event) => onQueryChangeAction(event.target.value)}
        onKeyDown={onKeyDownAction}
      />
    </>
  );
}

/** The modal search panel. It owns its accessible ids and the dialog's focus handling. */
type CommandPaletteDialogProps = {
  open: boolean;
  query: string;
  onQueryChangeAction: (query: string) => void;
  onKeyDownAction: (event: KeyboardEvent<HTMLInputElement>) => void;
  onCloseAction: () => void;
  matches: PaletteCommand[];
  contentMatches: ContentMatch[];
};

export function CommandPaletteDialog({
  open,
  query,
  onQueryChangeAction,
  onKeyDownAction,
  onCloseAction,
  matches,
  contentMatches,
}: CommandPaletteDialogProps) {
  const translate = useTranslations();
  const dialogRef = useModalDialog(open);
  const titleId = useId();
  const inputId = useId();
  const resultsId = useId();

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCloseAction();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCloseAction();
        }
      }}
    >
      <div className={styles.panel}>
        <h2 id={titleId} className="sr-only">
          {translate("general.searchOrJumpLabel")}
        </h2>
        <CommandPaletteSearch
          inputId={inputId}
          resultsId={resultsId}
          query={query}
          onQueryChangeAction={onQueryChangeAction}
          onKeyDownAction={onKeyDownAction}
        />
        <CommandPaletteResults
          resultsId={resultsId}
          matches={matches}
          contentMatches={contentMatches}
          onNavigateAction={onCloseAction}
        />
      </div>
    </dialog>
  );
}
