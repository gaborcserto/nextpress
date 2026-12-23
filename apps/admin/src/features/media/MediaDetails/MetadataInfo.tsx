import { type MediaDetails as Asset } from "@nextpress/shared/media";
import { useId } from "react";
import { FaCopy } from "react-icons/fa";
import { FaCircleInfo } from "react-icons/fa6";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import { AdminIconButton } from "@/ui/primitives";

import styles from "./MediaDetails.module.css";

import type { createAdminTranslations } from "@/lib/i18n/messages";

type InfoEntry = [label: string, value: React.ReactNode, canCopy?: boolean];
type MediaText = ReturnType<typeof createAdminTranslations<"media">>;
type DocumentText = ReturnType<typeof createAdminTranslations<"documents">>;

/** The technical facts shown in the popover; copyable values get a copy button. */
function infoEntries(
  asset: Asset,
  documents: boolean,
  text: MediaText,
  documentText: DocumentText,
): InfoEntry[] {
  return [
    [documents ? documentText("id") : text("id"), asset.id, true],
    ...(asset.originalMime && asset.originalMime !== asset.mime
      ? [[text("format"), asset.originalMime] as InfoEntry]
      : []),
    [
      text("createdAt"),
      <AdminTimestamp key="created" value={asset.createdAt} />,
    ],
    [
      text("updatedAt"),
      asset.updatedAt ? (
        <AdminTimestamp key="updated" value={asset.updatedAt} />
      ) : null,
    ],
    [documents ? documentText("url") : text("url"), asset.url, true],
    ...(documents
      ? ([
          [text("owner"), asset.uploadedById],
          [
            text("availability"),
            asset.publiclyAvailable
              ? text("publicDocument")
              : text("protectedDocument"),
          ],
        ] as InfoEntry[])
      : []),
    ...(asset.variants?.length
      ? [
          [
            text("variants"),
            asset.variants
              .map(({ id, width, height }) => `${id} (${width} × ${height})`)
              .join(", "),
          ] as InfoEntry,
        ]
      : []),
  ];
}

/** The file name, a popover with the technical facts, and the size, dimensions and folder. */
export function MetadataInfo({
  asset,
  documents,
  onCopy,
}: {
  asset: Asset;
  documents: boolean;
  onCopy: (value: string, label: string) => Promise<void>;
}) {
  const text = useTranslations("media");
  const documentText = useTranslations("documents");
  const { number } = useFormatter();
  const infoId = useId();
  const meta = [
    asset.originalMime ?? asset.mime,
    asset.width && asset.height ? `${asset.width} × ${asset.height} px` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className={styles.meta}>
      <strong>{asset.filename ?? asset.id}</strong>
      <button
        type="button"
        className={styles.infoPopover}
        popoverTarget={infoId}
        aria-label={text("technicalDetails")}
      >
        <FaCircleInfo aria-hidden="true" />
      </button>
      <div id={infoId} popover="auto" className={styles.infoContent}>
        <InfoList
          entries={infoEntries(asset, documents, text, documentText)}
          onCopy={onCopy}
        />
      </div>
      <br />
      {meta}
      {asset.size !== null &&
        ` · ${number(asset.size / 1024, { maximumFractionDigits: 1 })} KiB`}
      <br />
      {text("currentFolder")}: {asset.folderName ?? text("rootFolder")}
    </div>
  );
}

function InfoList({
  entries,
  onCopy,
}: {
  entries: InfoEntry[];
  onCopy: (value: string, label: string) => Promise<void>;
}) {
  const text = useTranslations("media");

  return (
    <dl className={styles.infoGrid}>
      {entries.map(([label, value, canCopy]) => (
        <div key={label} className={canCopy ? styles.infoWide : undefined}>
          <dt className="font-semibold">{label}</dt>
          <dd className="flex flex-wrap items-center gap-1">
            {value ?? text("unknown")}
            {canCopy && typeof value === "string" && (
              <AdminIconButton
                type="button"
                size="sm"
                variant="ghost"
                icon={FaCopy}
                aria-label={`${text("copy")} ${label}`}
                title={`${text("copy")} ${label}`}
                onClick={() => void onCopy(value, label)}
              />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
