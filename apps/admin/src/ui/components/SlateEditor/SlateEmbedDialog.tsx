import {
  embedAlignments,
  embedFrameSource,
  embedPresentation,
  embedProviderName,
  parseEmbedUrl,
  type EmbedAlignment,
  type EmbedErrorCode,
  type EmbedReference,
} from "@nextpress/shared/embeds";
import { useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminFormDialog } from "@/ui/primitives/AdminDialogHeader/AdminFormDialog";
import { AdminButton } from "@/ui/primitives/Buttons";
import { Input } from "@/ui/primitives/Input";
import { Select } from "@/ui/primitives/Select";

import type { EmbedElement } from "./slate.embed";

// The editor preview loads the provider the same way the public page does: sandboxed and only on request.
const previewSandbox =
  "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation";

/** Message keys for each validation failure; typed so a new error code cannot go untranslated. */
const errorKeys = {
  empty: "error.empty",
  "too-long": "error.tooLong",
  "invalid-url": "error.invalidUrl",
  "insecure-protocol": "error.insecureProtocol",
  "unsupported-provider": "error.unsupportedProvider",
  "unsupported-content": "error.unsupportedContent",
} as const satisfies Record<EmbedErrorCode, string>;

export type EmbedDialogValue = {
  embed: EmbedReference;
  align: EmbedAlignment | undefined;
};

/**
 * Inserts, edits or removes one embed. The editor receives only the validated reference, so the
 * dialog never accepts or stores pasted HTML, script or iframe markup.
 */
export function SlateEmbedDialog({
  current,
  onCancel,
  onConfirm,
  onRemove,
}: {
  current: EmbedElement | null;
  onCancel: () => void;
  onConfirm: (value: EmbedDialogValue) => void;
  onRemove: (() => void) | undefined;
}) {
  const translate = useTranslations("embed");
  const [url, setUrl] = useState(current?.url ?? "");
  const [align, setAlign] = useState<EmbedAlignment>(
    current?.align ?? "center",
  );
  const result = url.trim() === "" ? null : parseEmbedUrl(url);
  const embed = result?.ok ? result.embed : null;
  const presentation = embed ? embedPresentation(embed) : null;
  const error =
    result && !result.ok ? translate(errorKeys[result.error]) : undefined;
  const alignChoices = embedAlignments.map((value) => ({
    value,
    label: translate(`align.${value}`),
  }));

  return (
    <AdminFormDialog
      open
      title={current ? translate("editTitle") : translate("insertTitle")}
      pending={false}
      onClose={onCancel}
    >
      <form
        onSubmit={(event) => {
          // The dialog sits inside the editor's own form; its submit must not reach that form's save handler.
          event.preventDefault();
          event.stopPropagation();

          if (embed) {
            onConfirm({
              embed,
              align: presentation?.type === "portrait" ? align : undefined,
            });
          }
        }}
      >
        <Input
          label={translate("urlLabel")}
          type="url"
          name="embed-url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          fullWidth
          hint={translate("urlHint")}
          error={error}
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
          }}
        />

        {embed && presentation && (
          <p aria-live="polite" className="mt-3 text-sm text-(--text-muted)">
            {presentation.type === "link"
              ? translate("linkOnly", {
                  provider: embedProviderName(embed.provider),
                })
              : translate("detected", {
                  provider: embedProviderName(embed.provider),
                  kind: translate(`kind.${embed.kind}`),
                })}
          </p>
        )}

        {embed && presentation?.type === "portrait" && (
          <div className="mt-3">
            <Select
              label={translate("alignLabel")}
              value={align}
              options={alignChoices}
              onChangeAction={(value) => {
                const choice = embedAlignments.find((item) => item === value);

                if (choice) {
                  setAlign(choice);
                }
              }}
            />
          </div>
        )}

        {embed && presentation?.type !== "link" && (
          <EmbedPreview key={embed.url} embed={embed} />
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {onRemove && (
            <AdminButton
              type="button"
              variant="ghost"
              color="error"
              onClick={onRemove}
            >
              {translate("remove")}
            </AdminButton>
          )}
          <AdminButton type="button" variant="ghost" onClick={onCancel}>
            {translate("cancel")}
          </AdminButton>
          <AdminButton
            type="submit"
            variant="solid"
            color="primary"
            disabled={!embed}
          >
            {current ? translate("save") : translate("insert")}
          </AdminButton>
        </div>
      </form>
    </AdminFormDialog>
  );
}

/** A provider preview that loads only when the editor asks for it, and is discarded when the address changes. */
function EmbedPreview({ embed }: { embed: EmbedReference }) {
  const translate = useTranslations("embed");
  const [requested, setRequested] = useState(false);
  const frame = embedFrameSource(embed);
  const provider = embedProviderName(embed.provider);

  if (!frame) {
    return null;
  }

  if (!requested) {
    return (
      <div className="mt-4 flex flex-col items-start gap-2">
        <p className="text-sm text-(--text-muted)">
          {translate("previewNotice", { provider })}
        </p>
        <AdminButton
          type="button"
          variant="outline"
          onClick={() => {
            setRequested(true);
          }}
        >
          {translate("previewLoad")}
        </AdminButton>
      </div>
    );
  }

  return (
    <iframe
      className="mt-4 w-full rounded-(--radius-control)"
      style={{ aspectRatio: "16 / 9", maxInlineSize: "100%", border: 0 }}
      src={frame}
      title={translate("frameTitle", {
        provider,
        kind: translate(`kind.${embed.kind}`),
      })}
      sandbox={previewSandbox}
      allow="fullscreen; picture-in-picture"
      allowFullScreen
      loading="lazy"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
