"use client";

import {
  documentMime,
  MediaAssetSchema,
  MediaDetailsSchema,
  MediaEditSchema,
  type MediaDetails as Asset,
} from "@nextpress/shared/media";
import { useMemo, useState } from "react";
import useSWR from "swr";

import { ApiRequestError, apiFetch, jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import { AdminAsyncButton, AdminButton, ConfirmDialog } from "@/ui/primitives";

import { MediaDialog } from "../MediaDialog";
import { MediaThumbnail } from "../MediaThumbnail";
import { adminViewerImage, MediaViewer } from "../MediaViewer/MediaViewer";

async function fetchDetails(url: string) {
  return MediaDetailsSchema.parse(
    await jsonFetcher<unknown>(url, { cache: "no-store" }),
  );
}

export function MediaDetails({
  id,
  onClose,
  onChange,
  onDelete,
}: {
  id: string;
  onClose: () => void;
  onChange: () => void;
  onDelete: () => void;
}) {
  const text = useTranslations("media");
  const endpoint = `/api/media/${id}/metadata`;
  const { data, error } = useSWR(endpoint, fetchDetails, {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
  });

  return (
    <MediaDialog title={text("details")} onClose={onClose}>
      {error && <p role="alert">{text("loadError")}</p>}
      {!data && !error && <p role="status">{text("loading")}</p>}
      {data && (
        <MetadataForm
          key={id}
          asset={data}
          endpoint={endpoint}
          documents={data.mime === documentMime}
          onChange={onChange}
          onDelete={onDelete}
        />
      )}
    </MediaDialog>
  );
}

function MetadataForm({
  asset: initial,
  documents,
  endpoint,
  onChange,
  onDelete,
}: {
  asset: Asset;
  documents: boolean;
  endpoint: string;
  onChange: () => void;
  onDelete: () => void;
}) {
  const text = useTranslations("media");
  const documentText = useTranslations("documents");
  const [asset, setAsset] = useState(initial);
  const [decorative, setDecorative] = useState(initial.alt === "");
  const [showGif, setShowGif] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [deleteFailure, setDeleteFailure] = useState("");
  const viewerImage = useMemo(
    () => (documents ? null : adminViewerImage(asset)),
    [asset, documents],
  );

  async function save(form: FormData) {
    const alt = String(form.get("alt") ?? "").trim();
    const changes = MediaEditSchema.safeParse({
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

  async function copy(value: string) {
    setFailure("");

    try {
      await navigator.clipboard.writeText(value);
      setNotice(text("copied"));
    } catch {
      setFailure(text("copyError"));
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <section className="min-w-0 space-y-3">
        {documents ? (
          <a
            className="text-(--accent-text) underline"
            href={`/api/media/${asset.id}`}
          >
            {text("download")}
          </a>
        ) : (
          <MediaThumbnail asset={asset} showGif={showGif} />
        )}
        {viewerImage && (
          <>
            <AdminButton
              type="button"
              variant="outline"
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
            onClick={() => setShowGif(!showGif)}
          >
            {showGif ? text("hideGif") : text("showGif")}
          </AdminButton>
        )}
        <dl className="grid gap-2 text-sm wrap-anywhere">
          {[
            [documents ? documentText("id") : text("id"), asset.id, true],
            [text("filename"), asset.filename],
            [
              documents ? documentText("imageType") : text("imageType"),
              documents ? "PDF" : text("image"),
            ],
            [text("format"), asset.originalMime],
            [text("mime"), asset.mime],
            [
              text("size"),
              asset.size === null
                ? null
                : `${new Intl.NumberFormat().format(asset.size)} B`,
            ],
            [
              text("dimensions"),
              asset.width && asset.height
                ? `${asset.width} × ${asset.height}`
                : null,
            ],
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
            [
              text("usage"),
              asset.inUse === null
                ? null
                : asset.inUse
                  ? text("used")
                  : text("unused"),
            ],
          ].map(([label, value, canCopy]) => (
            <div key={String(label)}>
              <dt className="font-semibold">{label}</dt>
              <dd className="flex flex-wrap items-center gap-1">
                {value ?? text("unknown")}
                {canCopy && typeof value === "string" && (
                  <AdminButton
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`${text("copy")} ${label}`}
                    onClick={() => void copy(value)}
                  >
                    {text("copy")}
                  </AdminButton>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <form
        className="min-w-0 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save(new FormData(event.currentTarget));
        }}
      >
        {!documents && (
          <>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="checkbox"
                checked={decorative}
                onChange={(event) => setDecorative(event.currentTarget.checked)}
              />
              {text("decorative")}
            </label>
            <label className="grid gap-1">
              {text("alt")}
              <input
                name="alt"
                className="input w-full"
                maxLength={500}
                defaultValue={asset.alt ?? ""}
                disabled={decorative || saving}
              />
            </label>
          </>
        )}
        <label className="grid gap-1">
          {documents ? documentText("caption") : text("caption")}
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
        <div className="flex flex-wrap gap-2">
          <AdminAsyncButton type="submit" loading={saving}>
            {text("save")}
          </AdminAsyncButton>
          <AdminButton
            type="button"
            variant="outline"
            color="error"
            disabled={saving || asset.inUse === true}
            onClick={() => setConfirm(true)}
          >
            {text("delete")}
          </AdminButton>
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
      </form>
    </div>
  );
}
