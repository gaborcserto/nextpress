import { BsLink45Deg, BsX } from "react-icons/bs";
import { Editor, Range } from "slate";
import { useSlate } from "slate-react";

import { MediaDialog } from "@/features/media/MediaDialog";
import { useTranslations } from "@/lib/i18n/use-translations";
import {
  AdminButton,
  AdminIconButton,
  AdminToggleButton,
} from "@/ui/primitives/Buttons";

import { useSlateLink } from "./use-slate-link";

/** Add, edit and remove the link on the selection, with a dialog for the destination. */
export function SlateLinkActions() {
  const translate = useTranslations();
  const editor = useSlate();
  const href = Editor.marks(editor)?.href;
  const link = useSlateLink(editor, href);
  const canLink = Boolean(
    editor.selection && (href || Range.isExpanded(editor.selection)),
  );
  const title = href
    ? translate("editor.editLink")
    : translate("editor.addLink");

  const removeLabel = translate("editor.removeLink");

  return (
    <div className="flex gap-1">
      <AdminToggleButton
        type="button"
        size="sm"
        variant="ghost"
        title={title}
        aria-label={title}
        disabled={!canLink}
        pressed={Boolean(href)}
        icon={BsLink45Deg}
        onMouseDown={(event) => event.preventDefault()}
        onClick={link.open}
      />
      <AdminIconButton
        type="button"
        size="sm"
        variant="ghost"
        title={removeLabel}
        icon={BsX}
        aria-label={removeLabel}
        disabled={!href}
        onMouseDown={(event) => event.preventDefault()}
        onClick={link.remove}
      />
      {link.url !== null && (
        <LinkDialog
          title={title}
          url={link.url}
          invalid={link.invalid}
          onUrlChangeAction={link.setUrl}
          onApplyAction={link.apply}
          onCloseAction={link.close}
        />
      )}
    </div>
  );
}

function LinkDialog({
  title,
  url,
  invalid,
  onUrlChangeAction,
  onApplyAction,
  onCloseAction,
}: {
  title: string;
  url: string;
  invalid: boolean;
  onUrlChangeAction: (url: string) => void;
  onApplyAction: () => void;
  onCloseAction: () => void;
}) {
  const translate = useTranslations();

  return (
    <MediaDialog title={title} onClose={onCloseAction}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onApplyAction();
        }}
      >
        <label className="grid gap-1">
          {translate("editor.linkAddress")}
          <input
            className="input w-full"
            value={url}
            onChange={(event) => onUrlChangeAction(event.target.value)}
            aria-invalid={invalid}
            maxLength={2048}
          />
        </label>
        {invalid && (
          <p role="alert">{translate("editor.enterASiteRelativePathOrAn")}</p>
        )}
        <AdminButton type="submit" className="mt-3">
          {translate("editor.apply")}
        </AdminButton>
      </form>
    </MediaDialog>
  );
}
