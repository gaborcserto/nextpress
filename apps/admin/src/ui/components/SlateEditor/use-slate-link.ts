import { PageDestinationSchema } from "@nextpress/shared/page-document";
import { useEffect, useRef, useState } from "react";
import {
  Editor,
  Range,
  Transforms,
  type BaseEditor,
  type RangeRef,
} from "slate";
import { ReactEditor } from "slate-react";

import { applyLinkMark, linkRangeOf, removeLinkMark } from "./slate-link";

/** The link dialog: the URL being typed, its validity, and the range the link will apply to. */
export function useSlateLink(
  editor: BaseEditor & ReactEditor,
  href: string | undefined,
) {
  const selection = useRef<RangeRef | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  useEffect(
    () => () => {
      selection.current?.unref();
    },
    [],
  );

  function close() {
    const range = selection.current?.unref();
    selection.current = null;
    setUrl(null);

    if (range) {
      if (!editor.selection || !Range.equals(editor.selection, range)) {
        Transforms.select(editor, range);
      }

      requestAnimationFrame(() => ReactEditor.focus(editor));
    }
  }

  function open() {
    const range = linkRangeOf(editor, href);

    if (!range) {
      return;
    }

    selection.current = Editor.rangeRef(editor, range);
    setInvalid(false);
    setUrl(href ?? "");
  }

  function apply() {
    const result = PageDestinationSchema.safeParse(url?.trim());

    if (!result.success) {
      setInvalid(true);

      return;
    }

    applyLinkMark(editor, selection.current?.current ?? null, result.data);
    close();
  }

  function remove() {
    removeLinkMark(editor, linkRangeOf(editor, href) ?? null);
  }

  return { url, setUrl, invalid, open, close, apply, remove };
}
