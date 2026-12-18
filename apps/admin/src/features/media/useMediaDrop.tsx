"use client";

import { useRef, useState, type HTMLAttributes } from "react";
import { FaUpload } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";

import styles from "./MediaLibrary/MediaLibrary.module.css";

export function useMediaDrop(selectMode = false) {
  const text = useTranslations("media");
  const dragDepth = useRef(0);
  const [droppedFiles, setDroppedFiles] = useState<File[] | null>(null);
  const [draggingFiles, setDraggingFiles] = useState(false);

  const reset = () => {
    setDraggingFiles(false);
    dragDepth.current = 0;
  };
  const dropAreaProps: HTMLAttributes<HTMLDivElement> = {
    onDragEnter: (event) => {
      if (!Array.from(event.dataTransfer.types).includes("Files")) {
        return;
      }

      event.preventDefault();
      dragDepth.current++;

      if (!selectMode) {
        setDraggingFiles(true);
      }
    },
    onDragOver: (event) => {
      if (Array.from(event.dataTransfer.types).includes("Files")) {
        event.preventDefault();
      }
    },
    onDragLeave: (event) => {
      if (Array.from(event.dataTransfer.types).includes("Files")) {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
      }

      if (dragDepth.current === 0) {
        setDraggingFiles(false);
      }
    },
    onDrop: (event) => {
      if (!Array.from(event.dataTransfer.types).includes("Files")) {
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
  const dropOverlay = draggingFiles && (
    <div className={styles.dropOverlay} role="status">
      <div>
        <FaUpload aria-hidden="true" />
        <p>{text("dropFilesHere")}</p>
        <p>{text("uploadCurrentFolder")}</p>
      </div>
    </div>
  );

  return { droppedFiles, setDroppedFiles, reset, dropAreaProps, dropOverlay };
}
