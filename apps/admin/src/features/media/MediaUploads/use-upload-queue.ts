import { type MediaAsset } from "@nextpress/shared/media";
import { useCallback, useRef, useState } from "react";

import { batchLimit, cancelQueued, type Upload } from "./media-upload-rules";
import { useUploadRunner } from "./use-upload-runner";

type QueueOptions = {
  documents?: boolean;
  all?: boolean;
  multiple?: boolean;
  folderId?: string | null;
  onUploaded: (assets: MediaAsset[], complete: boolean) => void;
  onAssetUploaded?: (asset: MediaAsset) => void;
};

/** The picker's file list. A new selection replaces the list; a selection over the limit is refused. */
export function useUploadQueue({
  documents = false,
  all = false,
  multiple = true,
  folderId = null,
  onUploaded,
  onAssetUploaded,
}: QueueOptions) {
  const sequence = useRef(0);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [tooMany, setTooMany] = useState(false);
  const limit = multiple ? batchLimit : 1;
  const { run, running, control } = useUploadRunner({
    documents,
    all,
    folderId,
    onUploaded,
    onAssetUploaded,
    setUploads,
  });

  const select = useCallback(
    (files: readonly File[]) => {
      if (control.isBusy() || files.length === 0) {
        return;
      }

      setTooMany(files.length > limit);

      if (files.length > limit) {
        return;
      }

      const batch = files.map((file): Upload => ({
        id: sequence.current++,
        file,
        status: "queued",
      }));
      setUploads(batch);
      void run(batch);
    },
    [control, limit, run],
  );

  const stopQueued = useCallback(() => {
    control.requestStop();
    setUploads(cancelQueued);
  }, [control]);

  const remove = useCallback(
    (id: number) =>
      setUploads((current) => current.filter((item) => item.id !== id)),
    [],
  );

  return { uploads, running, tooMany, select, run, stopQueued, remove };
}
