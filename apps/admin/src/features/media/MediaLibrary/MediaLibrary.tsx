"use client";

import {
  AssetKindSchema,
  MediaBrowseSchema,
  type AssetKind,
  MediaIdSchema,
  type MediaBrowse,
} from "@nextpress/shared/media";
import { useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { useSWRConfig } from "swr";

import { useTranslations } from "@/lib/i18n/use-translations";
import { TabPanel, TabStrip } from "@/ui/components/TabStrip";
import { Section } from "@/ui/primitives";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { isMediaBrowseKey } from "../media-browse-key";
import { initialMediaQuery, MediaBrowser } from "../MediaBrowser/MediaBrowser";
import { MediaDetails } from "../MediaDetails/MediaDetails";
import { MediaUploads } from "../MediaUploads/MediaUploads";

export function MediaLibrary() {
  const params = useSearchParams();
  const { mutate } = useSWRConfig();
  const text = useTranslations("media");
  const panelPrefix = useId();
  const [notice, setNotice] = useState("");
  const {
    view,
    asset,
    kind: requestedKind,
    ...filters
  } = Object.fromEntries(params);
  const kind = AssetKindSchema.catch("all").parse(requestedKind);
  const documents = kind === "document";
  const parsed = MediaBrowseSchema.safeParse(
    documents ? { ...filters, mime: undefined } : filters,
  );
  const query = parsed.success ? parsed.data : initialMediaQuery;
  const assetId = MediaIdSchema.safeParse(asset);

  function setLocation(
    query: MediaBrowse,
    view?: string,
    asset?: string,
    nextKind: AssetKind = kind,
  ) {
    const next = new URLSearchParams({
      kind: nextKind,
      page: String(query.page),
      direction: query.direction,
      sort: query.sort,
    });

    if (query.q) {
      next.set("q", query.q);
    }

    if (query.mime && nextKind !== "document") {
      next.set("mime", query.mime);
    }

    if (view === "list") {
      next.set("view", view);
    }

    if (asset) {
      next.set("asset", asset);
    }

    window.history.pushState(null, "", `?${next}`);
  }

  function refresh() {
    void mutate(isMediaBrowseKey);
  }

  return (
    <AdminPageLayout
      title={text("library")}
      description={text("libraryDescription")}
    >
      <Section title={text("uploadFiles")}>
        <MediaUploads
          all={kind === "all"}
          documents={documents}
          onUploaded={refresh}
        />
      </Section>
      <div className="admin-tab-stack">
        <TabStrip
          label={text("library")}
          active={kind}
          tabs={AssetKindSchema.options.map((id) => ({
            id,
            panelId: `${panelPrefix}-${id}`,
            label: text(`assetKinds.${id}`),
          }))}
          onSelect={(tab) =>
            setLocation(
              { ...query, page: 1, mime: undefined },
              view,
              undefined,
              tab,
            )
          }
        />
        {AssetKindSchema.options
          .filter((tab) => tab !== kind)
          .map((tab) => (
            <TabPanel key={tab} id={`${panelPrefix}-${tab}`} active={false} />
          ))}
        <TabPanel id={`${panelPrefix}-${kind}`} active>
          <Section title={text("mediaFiles")}>
            {notice && (
              <p className="mb-2" role="status">
                {notice}
              </p>
            )}
            <MediaBrowser
              library
              showUploads={false}
              all={kind === "all"}
              documents={documents}
              query={query}
              onQuery={(next) => setLocation(next, view)}
              view={view === "list" ? "list" : "grid"}
              onView={(next) => setLocation(query, next)}
              onAsset={(asset) => setLocation(query, view, asset.id)}
            />
          </Section>
        </TabPanel>
      </div>
      {assetId.success && (
        <MediaDetails
          id={assetId.data}
          onClose={() => setLocation(query, view)}
          onChange={refresh}
          onDelete={() => {
            refresh();
            setLocation(query, view);
            setNotice(text("deleted"));
          }}
        />
      )}
    </AdminPageLayout>
  );
}

export function MediaAccessDenied() {
  const text = useTranslations("media");

  return <p role="alert">{text("forbidden")}</p>;
}
