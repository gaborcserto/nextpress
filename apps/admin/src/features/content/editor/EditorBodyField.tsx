import { DocumentImageField } from "@/features/media/editor-fields/DocumentImageField";
import { EMPTY_SLATE_VALUE, SlateEditor } from "@/ui/components";

import type { ComponentProps } from "react";
import type { Descendant } from "slate";

type PageDocument = NonNullable<
  ComponentProps<typeof DocumentImageField>["value"]
>;

/**
 * The rich body. When the document has a page-document (image-aware) form and the editor is not in
 * private-draft mode, the asset actions are offered; `contentKey` remounts the editor after recovery.
 */
export function EditorBodyField({
  content,
  pageDocument,
  contentKey,
  privateEditing,
  onContentChangeAction,
  onPageDocumentChangeAction,
}: {
  content: Descendant[] | undefined;
  pageDocument: PageDocument | null | undefined;
  contentKey: number;
  privateEditing: boolean;
  onContentChangeAction: (value: Descendant[]) => void;
  onPageDocumentChangeAction: (value: PageDocument) => void;
}) {
  const value = content ?? EMPTY_SLATE_VALUE;

  if (!privateEditing && pageDocument !== undefined) {
    return (
      <DocumentImageField
        value={pageDocument}
        onChange={onPageDocumentChangeAction}
        renderEditor={(actions) => (
          <SlateEditor
            key={contentKey}
            embedded
            assetActions={actions}
            value={value}
            onChangeAction={onContentChangeAction}
          />
        )}
      />
    );
  }

  return (
    <SlateEditor
      key={contentKey}
      embedded
      value={value}
      onChangeAction={onContentChangeAction}
    />
  );
}
