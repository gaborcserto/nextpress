import { useRef, useState, type HTMLAttributes } from "react";
import { FaUpload } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";

import styles from "./MediaLibrary/MediaLibrary.module.css";

/** Whether the drag carries files, as opposed to text or links that the drop area ignores. */
function carriesFiles(event: { dataTransfer: DataTransfer }) {
  return Array.from(event.dataTransfer.types).includes("Files");
}

export function useMediaDrop(selectMode = false) {
  const dragDepth = useRef(0);
  const [droppedFiles, setDroppedFiles] = useState<File[] | null>(null);
  const [draggingFiles, setDraggingFiles] = useState(false);

  const reset = () => {
    setDraggingFiles(false);
    dragDepth.current = 0;
  };
  // Files are counted on enter and leave so nested children do not flicker the overlay.
  const dropAreaProps: HTMLAttributes<HTMLDivElement> = {
    onDragEnter: (event) => {
      if (!carriesFiles(event)) {
        return;
      }

      event.preventDefault();
      dragDepth.current++;

      if (!selectMode) {
        setDraggingFiles(true);
      }
    },
    onDragOver: (event) => {
      if (carriesFiles(event)) {
        event.preventDefault();
      }
    },
    onDragLeave: (event) => {
      if (carriesFiles(event)) {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
      }

      if (dragDepth.current === 0) {
        setDraggingFiles(false);
      }
    },
    onDrop: (event) => {
      if (!carriesFiles(event)) {
        return;
      }

      event.preventDefault();
      dragDepth.current = 0;
      setDraggingFiles(false);

      if (selectMode) {
        return;
      }

      setDroppedFiles(Array.from(event.dataTransfer.files));
    },
  };
  const dropOverlay = draggingFiles && <DropOverlay />;

  return { droppedFiles, setDroppedFiles, reset, dropAreaProps, dropOverlay };
}

function DropOverlay() {
  const text = useTranslations("media");

  return (
    <div className={styles.dropOverlay} role="status">
      <div>
        <FaUpload aria-hidden="true" />
        <p>{text("dropFilesHere")}</p>
        <p>{text("uploadCurrentFolder")}</p>
      </div>
    </div>
  );
}
