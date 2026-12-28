import { useTranslations } from "@/lib/i18n/use-translations";

import styles from "./MediaDetails.module.css";
import {
  metadataDirty,
  type MetadataState,
  type useMetadataActions,
} from "./use-metadata-form";

type Actions = ReturnType<typeof useMetadataActions>;

/** The editable form: display title, alt text with its decorative flag, caption, description and feedback. */
export function MetadataFields({
  state,
  actions,
  documents,
  formId,
}: {
  state: MetadataState;
  actions: Actions;
  documents: boolean;
  formId: string;
}) {
  const altMissing =
    !documents && !state.decorative && state.altDraft.trim() === "";

  return (
    <form
      id={formId}
      className={styles.form}
      onChange={(event) =>
        state.setDirty(
          metadataDirty(event.currentTarget, state.asset, documents),
        )
      }
      onSubmit={(event) => {
        event.preventDefault();
        void actions.save(new FormData(event.currentTarget));
      }}
    >
      <TitleField state={state} />
      {!documents && (
        <AltField state={state} formId={formId} altMissing={altMissing} />
      )}
      <TextFields state={state} documents={documents} />
      {state.notice && <p role="status">{state.notice}</p>}
      {state.failure && (
        <p role="alert" className="text-(--danger-text)">
          {state.failure}
        </p>
      )}
    </form>
  );
}

function TitleField({ state }: { state: MetadataState }) {
  const text = useTranslations("media");

  return (
    <div className="grid gap-1">
      <label className="grid gap-1">
        {text("displayTitle")}
        <input
          name="title"
          className="input w-full"
          maxLength={500}
          defaultValue={state.asset.title ?? ""}
          readOnly={state.saving}
        />
      </label>
    </div>
  );
}

/** The caption and description fields; a document's caption uses its own label. */
function TextFields({
  state,
  documents,
}: {
  state: MetadataState;
  documents: boolean;
}) {
  const text = useTranslations("media");
  const documentText = useTranslations("documents");

  return (
    <>
      <label className="grid gap-1">
        {documents ? documentText("metadataCaption") : text("caption")}
        <textarea
          name="caption"
          className="textarea w-full"
          maxLength={500}
          defaultValue={state.asset.caption ?? ""}
          readOnly={state.saving}
        />
      </label>
      <label className="grid gap-1">
        {text("description")}
        <textarea
          name="description"
          className="textarea w-full"
          maxLength={2000}
          defaultValue={state.asset.description ?? ""}
          readOnly={state.saving}
        />
      </label>
    </>
  );
}

function AltField({
  state,
  formId,
  altMissing,
}: {
  state: MetadataState;
  formId: string;
  altMissing: boolean;
}) {
  const text = useTranslations("media");
  const altId = `${formId}-alt`;
  const altHelpId = `${formId}-alt-help`;

  return (
    <div className={styles.alt}>
      <label className="label" htmlFor={altId}>
        <span className="label-text text-sm">{text("alt")}</span>
      </label>
      <textarea
        id={altId}
        name="alt"
        rows={2}
        maxLength={500}
        className={`textarea w-full ${altMissing ? styles.altMissing : ""}`}
        value={state.altDraft}
        placeholder={text("altPlaceholder")}
        disabled={state.decorative || state.saving}
        aria-invalid={altMissing || undefined}
        aria-describedby={altMissing ? altHelpId : undefined}
        onChange={(event) => state.setAltDraft(event.target.value)}
      />
      {altMissing && (
        <p id={altHelpId} className={styles.altHelp}>
          {text("altMissingHelp")}
        </p>
      )}
      <label className={styles.decorative}>
        <input
          type="checkbox"
          className="checkbox"
          checked={state.decorative}
          onChange={(event) => state.setDecorative(event.currentTarget.checked)}
        />
        {text("decorative")}
      </label>
    </div>
  );
}
