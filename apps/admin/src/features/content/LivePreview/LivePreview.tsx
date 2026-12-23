import { useId, useState, type ReactNode } from "react";
import { FaEye, FaEyeSlash } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives";

import { useLivePreviewLifecycle } from "./live-preview-effects";
import {
  useFrontendAvailability,
  type AcknowledgedSave,
} from "./live-preview-hooks";
import {
  useLivePreviewActions,
  useLivePreviewDelivery,
  useLivePreviewView,
  type LivePreviewDelivery,
  type LivePreviewView as ViewState,
} from "./live-preview-state";
import { LivePreviewView } from "./LivePreviewView";

import type { HomepageDraft } from "./live-preview-bridge";
import type { PreviewSnapshot, PreviewValues } from "./live-preview-snapshot";

const origin = process.env.NEXT_PUBLIC_PREVIEW_ORIGIN;

export type LivePreviewProps = {
  children?: ReactNode;
  renderHeader?: (previewAction: ReactNode) => ReactNode;
  kind?: "pages" | "posts";
  id?: string;
  savedContent?: { title: string; slug: string };
  values?: PreviewValues;
  snapshot?: PreviewSnapshot;
  privateSnapshot?: PreviewSnapshot;
  /** Home page only: the unsaved composition resolved for the template the public site uses. */
  homepageDraft?: HomepageDraft | null;
};

/** The snapshot to show: the private draft, then the provided snapshot, then the loaded saved revision of the same page. */
function savedSnapshotOf({
  privateSnapshot,
  snapshot,
  acknowledgedSave,
  id,
  savedContent,
}: {
  privateSnapshot: PreviewSnapshot | undefined;
  snapshot: PreviewSnapshot | undefined;
  acknowledgedSave: AcknowledgedSave | null;
  id: string | undefined;
  savedContent: LivePreviewProps["savedContent"];
}) {
  if (privateSnapshot ?? snapshot) {
    return privateSnapshot ?? snapshot ?? null;
  }

  return acknowledgedSave?.id === id &&
    acknowledgedSave?.source === savedContent
    ? (acknowledgedSave?.snapshot ?? null)
    : null;
}

/** The preview's state, saved source and effects, assembled for the render. */
function useLivePreviewModel({
  kind = "pages",
  id,
  values,
  snapshot,
  privateSnapshot,
  savedContent,
  homepageDraft = null,
}: LivePreviewProps) {
  const view = useLivePreviewView(Boolean(snapshot));
  const [acknowledgedSave, setAcknowledgedSave] =
    useState<AcknowledgedSave | null>(null);
  const saved = savedSnapshotOf({
    privateSnapshot,
    snapshot,
    acknowledgedSave,
    id,
    savedContent,
  });
  const delivery = useLivePreviewDelivery(homepageDraft);
  const url = origin
    ? `${origin}/live-preview?locale=${view.locale}#${delivery.session}`
    : "";

  const actions = useLivePreviewActions(view, delivery, url);

  useLivePreviewLifecycle({
    view,
    delivery,
    origin,
    kind,
    values,
    saved,
    id,
    snapshot,
    privateSnapshot,
    savedContent,
    setAcknowledgedSave,
  });

  return {
    view,
    delivery,
    actions,
    saved,
    url,
    clearAcknowledgedSave: () => setAcknowledgedSave(null),
  };
}

/** Live preview of a page or post beside its editor, sourced from unsaved values or a saved snapshot. */
export default function LivePreview(props: LivePreviewProps) {
  const tooltipId = useId();
  const model = useLivePreviewModel(props);
  const frontendAvailability = useFrontendAvailability(
    origin,
    model.view.setOpen,
    model.view.setFullscreen,
  );

  return (
    <LivePreviewView
      origin={origin}
      tooltipId={tooltipId}
      url={model.url}
      values={props.values}
      saved={model.saved}
      frontendAvailability={frontendAvailability}
      previewAction={
        <PreviewToggle
          view={model.view}
          delivery={model.delivery}
          onClosedSaved={model.clearAcknowledgedSave}
        />
      }
      renderHeader={props.renderHeader}
      view={model.view}
      delivery={model.delivery}
      actions={model.actions}
      previewUnavailable={model.delivery.status === "unavailable"}
    >
      {props.children}
    </LivePreviewView>
  );
}

/** Opens or closes the preview; opening starts a fresh load of the saved revision and delivery status. */
function PreviewToggle({
  view,
  delivery,
  onClosedSaved,
}: {
  view: ViewState;
  delivery: LivePreviewDelivery;
  onClosedSaved: () => void;
}) {
  const text = useTranslations("preview");

  return (
    <AdminButton
      type="button"
      variant="ghost"
      aria-expanded={view.open}
      onClick={() => {
        if (!view.open) {
          delivery.setStatus("loading");
          delivery.setSavedUnavailable(false);
          onClosedSaved();
        }

        view.setOpen(!view.open);
        view.setMobilePreview(!view.open);
      }}
    >
      {view.open ? (
        <FaEyeSlash aria-hidden="true" />
      ) : (
        <FaEye aria-hidden="true" />
      )}
      {view.open ? text("close") : text("title")}
    </AdminButton>
  );
}
