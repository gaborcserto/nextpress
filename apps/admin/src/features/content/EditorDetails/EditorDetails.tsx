"use client";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";

import DocumentId from "../DocumentId";
import styles from "./EditorDetails.module.css";

/** Record facts that stay out of the way of the editing cards. */
export function EditorDetails({
  id,
  createdAt,
  updatedAt,
}: {
  id?: string;
  createdAt?: string;
  updatedAt?: string;
}) {
  const translate = useTranslations();

  return (
    <div className={styles.details}>
      {createdAt && (
        <p>
          <span>{translate("content.created")}</span>{" "}
          <AdminTimestamp value={createdAt} />
        </p>
      )}
      {updatedAt && (
        <p>
          <span>{translate("content.lastModified")}</span>{" "}
          <AdminTimestamp value={updatedAt} />
        </p>
      )}
      {id && <DocumentId id={id} />}
    </div>
  );
}
