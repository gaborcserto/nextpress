import { type MediaAsset } from "@nextpress/shared/media";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

import { useTranslations } from "@/lib/i18n/use-translations";

import { type Upload } from "./media-upload-rules";
import { startUploadBatch } from "./upload-batch";

type RunnerOptions = {
  documents: boolean;
  all: boolean;
  folderId: string | null;
  onUploaded: (assets: MediaAsset[], complete: boolean) => void;
  onAssetUploaded?: (asset: MediaAsset) => void;
  setUploads: Dispatch<SetStateAction<Upload[]>>;
};

/**
 * The batch lifecycle: one batch at a time, a running flag for the UI, and a stop request that
 * cancels files that have not started. It is separate from the selection list because it has its
 * own busy and stop state, which the selection reads through `control`.
 */
export function useUploadRunner({
  documents,
  all,
  folderId,
  onUploaded,
  onAssetUploaded,
  setUploads,
}: RunnerOptions) {
  const text = useTranslations("media");
  const busy = useRef(false);
  const stop = useRef(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    // React Strict Mode runs this effect twice; the first cleanup sets the stop flag.
    stop.current = false;

    return () => {
      stop.current = true;
    };
  }, []);

  const run = useCallback(
    (batch: Upload[]) =>
      startUploadBatch(
        batch,
        { busy, stop, setRunning },
        {
          text,
          documents,
          all,
          folderId,
          setUploads,
          onAssetUploaded,
          onUploaded,
        },
      ),
    [all, documents, folderId, onAssetUploaded, onUploaded, setUploads, text],
  );

  const control = useMemo(
    () => ({
      isBusy: () => busy.current,
      requestStop: () => {
        stop.current = true;
      },
    }),
    [],
  );

  return { run, running, control };
}
