"use client";

import {
  documentMime,
  MediaAssetSchema,
  MediaDetailsSchema,
  MediaEditSchema,
  type MediaDetails as Asset,
} from "@nextpress/shared/media";
import { useEffect, useId, useRef, useState } from "react";
import {
  FaCopy,
  FaExchangeAlt,
  FaEye,
  FaSave,
  FaTimes,
  FaTrash,
} from "react-icons/fa";
import { FaCircleInfo, FaXmark } from "react-icons/fa6";
import useSWR from "swr";

import { ApiRequestError, apiFetch, jsonFetcher } from "@/lib/api";
import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import {
  AdminAsyncButton,
  AdminButton,
  AdminIconButton,
  ConfirmDialog,
} from "@/ui/primitives";

import { MediaThumbnail } from "../MediaThumbnail";
import styles from "./MediaDetails.module.css";
import { adminViewerImage, MediaViewer } from "../MediaViewer/MediaViewer";

async function fetchDetails(url: string) {
  return MediaDetailsSchema.parse(
    await jsonFetcher<unknown>(url, { cache: "no-store" }),
  );
}

/**
 * Details for one media record, shown beside the library grid or inside the
 * editor picker. Alt text, copy, rename, move and delete stay visible; the
 * remaining metadata sits in a disclosure so the panel stays short.
 */
export function MediaDetails({
  id,
  onClose,
  onChange,
  onDelete,
  onMove,
  onUse,
}: {
  id: string;
  onClose: () => void;
  onChange: () => void;
  onDelete: () => void;
  onMove?: (id: string) => void;
  onUse?: (asset: Asset) => void;
}) {
  const text = useTranslations("media");
  const endpoint = `/api/media/${id}/metadata`;
  const { data, error, isValidating, mutate } = useSWR(endpoint, fetchDetails, {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
  });

  return (
    <aside className={styles.panel} aria-label={text("details")}>
      {error && (
        <div className="grid justify-items-start gap-2">
          <p role="alert">{text("loadError")}</p>
          <AdminAsyncButton
            type="button"
            variant="outline"
            loading={isValidating}
            loadingLabel={text("retrying")}
            onClick={() => void mutate()}
          >
            {text("retry")}
          </AdminAsyncButton>
        </div>
      )}
      {!data && !error && <p role="status">{text("loading")}</p>}
      {data && (
        <MetadataForm
          key={id}
          asset={data}
          endpoint={endpoint}
          onChange={onChange}
          onClose={onClose}
          onDelete={onDelete}
          onMove={onMove}
          onUse={onUse}
        />
      )}
    </aside>
  );
}

function MetadataForm({
  asset: initial,
  endpoint,
  onChange,
  onClose,
  onDelete,
  onMove,
  onUse,
}: {
  asset: Asset;
  endpoint: string;
  onChange: () => void;
  onClose: () => void;
  onDelete: () => void;
  onMove?: (id: string) => void;
  onUse?: (asset: Asset) => void;
}) {
  const text = useTranslations("media");
  const documentText = useTranslations("documents");
  const { number } = useFormatter();
  const documents = initial.mime === documentMime;
  const formId = useId();
  const altId = useId();
  const altHelpId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [asset, setAsset] = useState(initial);
  const [decorative, setDecorative] = useState(initial.alt === "");
  const [altDraft, setAltDraft] = useState(initial.alt ?? "");
  const [showGif, setShowGif] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [deleteFailure, setDeleteFailure] = useState("");
  const viewerImage = documents ? null : adminViewerImage(asset);
  const altMissing = !documents && !decorative && altDraft.trim() === "";
  const infoId = useId();

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  async function remove() {
    setDeleting(true);
    setDeleteFailure("");

    try {
      const response = await apiFetch(`/api/media/${asset.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new ApiRequestError("Delete failed", response.status);
      }

      onDelete();
    } catch (error) {
      setDeleteFailure(
        error instanceof ApiRequestError && error.status === 409
          ? text("deleteConflict")
          : text("deleteError"),
      );
    } finally {
      setDeleting(false);
    }
  }

  async function copy(value: string, label: string) {
    setFailure("");

    try {
      await navigator.clipboard.writeText(value);
      setNotice(text("copied"));
    } catch {
      setFailure(`${label}: ${text("copyError")}`);
    }
  }

  async function save(form: FormData) {
    const alt = String(form.get("alt") ?? "").trim();
    const changes = MediaEditSchema.safeParse({
      title: form.get("title"),
      alt: documents ? null : decorative ? "" : alt || null,
      caption: form.get("caption"),
      description: form.get("description"),
    });

    if (!changes.success) {
      setFailure(text("saveError"));

      return;
    }

    setSaving(true);
    setFailure("");
    setNotice("");

    try {
      const response = await jsonFetcher<unknown>(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes.data),
      });
      setAsset({ ...asset, ...MediaAssetSchema.parse(response) });
      setNotice(text("saved"));
      onChange();
    } catch {
      setFailure(text("saveError"));
    } finally {
      setSaving(false);
    }
  }

  const meta = [
    asset.originalMime ?? asset.mime,
    asset.width && asset.height ? `${asset.width} × ${asset.height} px` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <header className={styles.header}>
        <div className="min-w-0">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className={`${styles.title} wrap-anywhere`}
          >
            {text("details")}
          </h2>
        </div>
        <AdminIconButton
          icon={FaTimes}
          variant="ghost"
          size="sm"
          aria-label={text("closeDetails")}
          title={text("closeDetails")}
          onClick={onClose}
        />
      </header>

      <div className={styles.scroll}>
        <div className={styles.preview}>
          {documents ? (
            <a className={styles.link} href={`/api/media/${asset.id}`}>
              {text("download")}
            </a>
          ) : (
            <MediaThumbnail asset={asset} showGif={showGif} />
          )}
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
              <dl className={styles.infoGrid}>
                {[
                  [documents ? documentText("id") : text("id"), asset.id, true],
                  ...(asset.originalMime && asset.originalMime !== asset.mime
                    ? [[text("format"), asset.originalMime]]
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
                  [
                    documents ? documentText("url") : text("url"),
                    asset.url,
                    true,
                  ],
                  ...(documents
                    ? [
                        [text("owner"), asset.uploadedById],
                        [
                          text("availability"),
                          asset.publiclyAvailable
                            ? text("publicDocument")
                            : text("protectedDocument"),
                        ],
                      ]
                    : []),
                  ...(asset.variants?.length
                    ? [
                        [
                          text("variants"),
                          asset.variants
                            .map(
                              ({ id, width, height }) =>
                                `${id} (${width} × ${height})`,
                            )
                            .join(", "),
                        ],
                      ]
                    : []),
                ].map(([label, value, canCopy]) => (
                  <div
                    key={String(label)}
                    className={canCopy ? styles.infoWide : undefined}
                  >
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
                          onClick={() => void copy(value, String(label))}
                        />
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <br />
            {meta}
            {asset.size !== null &&
              ` · ${number(asset.size / 1024, { maximumFractionDigits: 1 })} KiB`}
            <br />
            {text("currentFolder")}: {asset.folderName ?? text("rootFolder")}
          </div>
          {asset.inUse === true && (
            <section
              aria-labelledby="media-usage-heading"
              className="grid gap-2"
            >
              <h3 id="media-usage-heading" className="font-semibold">
                {text("referencedContent")}
              </h3>
              {asset.references?.length ? (
                <ul className="grid gap-1 text-sm">
                  {asset.references.map((reference) => (
                    <li key={reference.id}>
                      <a
                        className={styles.link}
                        href={`/admin/${reference.type === "POST" ? "posts" : "pages"}/${reference.id}`}
                      >
                        {reference.title}
                      </a>
                      <span className="text-(--text-muted)">
                        {" "}
                        ·{" "}
                        {text(
                          reference.status === "PUBLISHED"
                            ? "published"
                            : "draft",
                        )}{" "}
                        ·{" "}
                        {reference.uses
                          .map((use) => text(`referenceUse.${use}`))
                          .join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm">{text("retainedReferenceNotice")}</p>
              )}
              {asset.referencesMayBeIncomplete && (
                <p className="text-sm text-(--text-muted)">
                  {text("referencesMayBeIncomplete")}
                </p>
              )}
            </section>
          )}

          {viewerImage && (
            <>
              <AdminButton
                type="button"
                icon={FaEye}
                className="w-full"
                onClick={(event) => {
                  event.currentTarget.focus();
                  setViewing(true);
                }}
              >
                {text("viewImage")}
              </AdminButton>
              <MediaViewer
                images={[viewerImage]}
                index={viewing ? 0 : null}
                onIndexChange={() => {}}
                onClose={() => setViewing(false)}
              />
            </>
          )}
          {asset.mime === "image/gif" && (
            <AdminButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowGif(!showGif)}
            >
              {showGif ? text("hideGif") : text("showGif")}
            </AdminButton>
          )}
        </div>

        <form
          id={formId}
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            void save(new FormData(event.currentTarget));
          }}
        >
          <div className="grid gap-1">
            <label className="grid gap-1">
              {text("displayTitle")}
              <input
                ref={titleRef}
                name="title"
                className="input w-full"
                maxLength={500}
                defaultValue={asset.title ?? ""}
                readOnly={saving}
              />
            </label>
          </div>
          {!documents && (
            <div className={styles.alt}>
              <label className="label" htmlFor={altId}>
                <span className="label-text text-sm">{text("alt")}</span>
              </label>
              <textarea
                id={altId}
                name="alt"
                rows={2}
                maxLength={500}
                className={`textarea w-full ${altMissing ? styles.altMissing : ""}`}
                value={altDraft}
                placeholder={text("altPlaceholder")}
                disabled={decorative || saving}
                aria-invalid={altMissing || undefined}
                aria-describedby={altMissing ? altHelpId : undefined}
                onChange={(event) => setAltDraft(event.target.value)}
              />
              {altMissing && (
                <p id={altHelpId} className={styles.altHelp}>
                  {text("altMissingHelp")}
                </p>
              )}
              <label className={styles.decorative}>
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={decorative}
                  onChange={(event) =>
                    setDecorative(event.currentTarget.checked)
                  }
                />
                {text("decorative")}
              </label>
            </div>
          )}

          <label className="grid gap-1">
            {documents ? documentText("metadataCaption") : text("caption")}
            <textarea
              name="caption"
              className="textarea w-full"
              maxLength={500}
              defaultValue={asset.caption ?? ""}
              readOnly={saving}
            />
          </label>
          <label className="grid gap-1">
            {text("description")}
            <textarea
              name="description"
              className="textarea w-full"
              maxLength={2000}
              defaultValue={asset.description ?? ""}
              readOnly={saving}
            />
          </label>

          {notice && <p role="status">{notice}</p>}
          {failure && (
            <p role="alert" className="text-(--danger-text)">
              {failure}
            </p>
          )}
        </form>
      </div>

      <div className={styles.footer}>
        <AdminButton type="button" icon={FaXmark} onClick={onClose}>
          {text("cancel")}
        </AdminButton>
        <AdminAsyncButton
          type="submit"
          form={formId}
          color="primary"
          loading={saving}
          icon={FaSave}
        >
          {text("save")}
        </AdminAsyncButton>
        <div className={styles.actions}>
          {onUse && (
            <AdminButton
              type="button"
              color="primary"
              onClick={() => onUse(asset)}
            >
              {documents ? text("useFile") : text("useImage")}
            </AdminButton>
          )}
          <AdminButton
            type="button"
            variant="ghost"
            icon={FaCopy}
            onClick={() => void copy(asset.url, text("copyUrl"))}
          >
            {text("copyUrl")}
          </AdminButton>
          {onMove && (
            <AdminButton
              type="button"
              variant="ghost"
              icon={FaExchangeAlt}
              onClick={() => onMove(asset.id)}
            >
              {text("moveFile")}
            </AdminButton>
          )}
        </div>
        <div className={styles.deleteAction}>
          <AdminButton
            type="button"
            variant="ghost"
            color="error"
            icon={FaTrash}
            title={asset.inUse === true ? text("cannotDeleteInUse") : undefined}
            disabled={saving || deleting || asset.inUse === true}
            onClick={() => setConfirm(true)}
          >
            {text("delete")}
          </AdminButton>
        </div>
        {deleteFailure && !confirm && (
          <p role="alert" className="text-(--danger-text)">
            {deleteFailure}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={confirm}
        title={text("deleteTitle")}
        confirmLabel={text("delete")}
        cancelLabel={text("cancel")}
        confirmColor="error"
        loading={deleting}
        error={deleteFailure}
        onCancelAction={() => setConfirm(false)}
        onConfirmAction={() => void remove()}
      >
        {text("deleteConfirm")}
      </ConfirmDialog>
    </>
  );
}
