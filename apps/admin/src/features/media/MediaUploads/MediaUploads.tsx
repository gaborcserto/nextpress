import { type MediaAsset } from "@nextpress/shared/media";
import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type RefObject,
} from "react";

import { needsAttention } from "./media-upload-rules";
import {
  MediaUploadList,
  UploadProgressBar,
  UploadQueueNotes,
} from "./MediaUploadList";
import { MediaUploadPrompt, UploadInput } from "./MediaUploadPrompt";
import { useUploadQueue } from "./use-upload-queue";

type UploadProps = {
  onUploaded: (assets: MediaAsset[], complete: boolean) => void;
  onAssetUploaded?: (asset: MediaAsset) => void;
  documents?: boolean;
  all?: boolean;
  multiple?: boolean;
  folderId?: string | null;
  droppedFiles?: File[] | null;
  onDroppedFilesHandled?: () => void;
  dropTarget?: boolean;
  singleHint?: string;
  pickerRef?: RefObject<HTMLInputElement | null>;
  integrated?: boolean;
};

type PickerSettings = Pick<
  UploadProps,
  | "documents"
  | "all"
  | "multiple"
  | "dropTarget"
  | "singleHint"
  | "pickerRef"
  | "integrated"
>;

export function MediaUploads({
  droppedFiles = null,
  onDroppedFilesHandled,
  ...props
}: UploadProps) {
  const queue = useUploadQueue(props);
  const { select } = queue;

  useEffect(() => {
    if (droppedFiles) {
      select(droppedFiles);
      onDroppedFilesHandled?.();
    }
  }, [droppedFiles, onDroppedFilesHandled, select]);

  return (
    <UploadSurface
      queue={queue}
      picker={{
        documents: props.documents ?? false,
        all: props.all ?? false,
        multiple: props.multiple ?? true,
        dropTarget: props.dropTarget ?? true,
        integrated: props.integrated ?? false,
        singleHint: props.singleHint,
        pickerRef: props.pickerRef,
      }}
    />
  );
}

function UploadSurface({
  queue,
  picker,
}: {
  queue: ReturnType<typeof useUploadQueue>;
  picker: PickerSettings & {
    documents: boolean;
    all: boolean;
    multiple: boolean;
    integrated: boolean;
    dropTarget: boolean;
  };
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const { integrated } = picker;

  return (
    <section
      hidden={
        integrated &&
        !queue.tooMany &&
        !queue.uploads.some(({ status }) => needsAttention(status))
      }
      className={sectionClassName(integrated, dragging)}
      {...(picker.dropTarget
        ? dropZoneHandlers(setDragging, queue.select)
        : {})}
    >
      <UploadContents queue={queue} picker={picker} inputRef={inputRef} />
    </section>
  );
}

function UploadContents({
  queue,
  picker,
  inputRef,
}: {
  queue: ReturnType<typeof useUploadQueue>;
  picker: PickerSettings & {
    documents: boolean;
    all: boolean;
    multiple: boolean;
    integrated: boolean;
  };
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const { integrated, multiple, documents, all } = picker;

  return (
    <>
      {!integrated && (
        <MediaUploadPrompt
          documents={documents}
          all={all}
          multiple={multiple}
          singleHint={picker.singleHint}
          running={queue.running}
          onBrowse={() => inputRef.current?.click()}
        />
      )}
      {queue.running && !integrated && (
        <UploadProgressBar uploads={queue.uploads} />
      )}
      <UploadInput
        inputRef={picker.pickerRef ?? inputRef}
        documents={documents}
        all={all}
        multiple={multiple}
        disabled={queue.running}
        onFiles={queue.select}
      />
      <MediaUploadList
        uploads={queue.uploads}
        integrated={integrated}
        running={queue.running}
        onRetry={(item) => void queue.run([item])}
        onRemove={queue.remove}
      />
      <UploadQueueNotes queue={queue} multiple={multiple} />
    </>
  );
}

function sectionClassName(integrated: boolean, dragging: boolean) {
  if (integrated) {
    return "min-w-0";
  }

  const border = dragging
    ? "border-(--accent-solid) bg-(--accent-solid)/10"
    : "border-(--field-border) bg-(--surface-rail)";

  return `block w-full min-w-0 rounded-(--radius-surface) border border-dashed p-4 text-center transition-colors sm:p-6 ${border}`;
}

function dropZoneHandlers(
  setDragging: (dragging: boolean) => void,
  select: (files: readonly File[]) => void,
) {
  return {
    onDragEnter: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (
        !(event.relatedTarget instanceof Node) ||
        !event.currentTarget.contains(event.relatedTarget)
      ) {
        setDragging(false);
      }
    },
    onDragOver: (event: DragEvent<HTMLElement>) => event.preventDefault(),
    onDrop: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      setDragging(false);
      select(Array.from(event.dataTransfer.files));
    },
  };
}
