import { type ReactNode } from "react";
import { FaCompress, FaExpand, FaExternalLinkAlt } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton, AdminIconButton } from "@/ui/primitives";
import { Select } from "@/ui/primitives/Select";
import { Toggle } from "@/ui/primitives/Toggle";
import { Tooltip } from "@/ui/primitives/Tooltip/Tooltip";

import styles from "./LivePreview.module.css";

import type { FrontendAvailability } from "./live-preview-hooks";
import type { PreviewSnapshot, PreviewValues } from "./live-preview-snapshot";
import type {
  LivePreviewActions,
  LivePreviewDelivery,
  LivePreviewView as ViewState,
} from "./live-preview-state";

export type PreviewViewProps = {
  origin: string | undefined;
  tooltipId: string;
  url: string;
  children?: ReactNode;
  values?: PreviewValues;
  saved: PreviewSnapshot | null;
  frontendAvailability: FrontendAvailability;
  previewAction: ReactNode;
  renderHeader?: (previewAction: ReactNode) => ReactNode;
  view: ViewState;
  delivery: LivePreviewDelivery;
  actions: LivePreviewActions;
  previewUnavailable: boolean;
};

/** The preview's toggle, split layout and panel. The panel only renders once the frontend is reachable. */
export function LivePreviewView(props: PreviewViewProps) {
  const { renderHeader, frontendAvailability, previewAction, children, view } =
    props;

  return (
    <>
      {renderHeader
        ? renderHeader(
            frontendAvailability === "available" ? previewAction : null,
          )
        : frontendAvailability === "available"
          ? previewAction
          : null}
      <div
        className={view.open && children ? styles.split : undefined}
        data-preview={view.open && view.mobilePreview}
      >
        <div className={styles.editor}>{children}</div>
        {view.open && frontendAvailability === "available" && (
          <PreviewPanel {...props} />
        )}
      </div>
    </>
  );
}

function PreviewPanel(props: PreviewViewProps) {
  const text = useTranslations("preview");
  const { view, delivery } = props;
  const { previewPanel } = delivery;

  return (
    <section
      ref={previewPanel}
      className={`${styles.preview} ${view.fullscreen ? styles.fullscreen : ""}`}
      aria-label={text("title")}
      aria-modal={view.fullscreen ? true : undefined}
      role={view.fullscreen ? "dialog" : undefined}
      aria-labelledby="live-preview-heading"
    >
      <PreviewHeader {...props} />
      <PreviewControls {...props} />
      <PreviewStatus {...props} />
      <PreviewFrame {...props} />
    </section>
  );
}

function PreviewHeader({
  origin,
  tooltipId,
  view,
  delivery,
  actions,
}: PreviewViewProps) {
  const text = useTranslations("preview");
  const { fullscreenTrigger } = delivery;

  return (
    <header className={styles.previewHeader}>
      <h2 id="live-preview-heading">{text("title")}</h2>
      <div className={styles.previewHeaderActions}>
        {origin && (
          <Tooltip id={`${tooltipId}-new-tab`} content={text("newTab")}>
            <AdminIconButton
              icon={FaExternalLinkAlt}
              variant="ghost"
              size="sm"
              aria-label={text("newTab")}
              onClick={actions.openPreviewTab}
            />
          </Tooltip>
        )}
        <Tooltip
          id={`${tooltipId}-fullscreen`}
          content={
            view.fullscreen ? text("exitFullscreen") : text("fullscreen")
          }
        >
          <AdminIconButton
            ref={fullscreenTrigger}
            variant="ghost"
            size="sm"
            icon={view.fullscreen ? FaCompress : FaExpand}
            aria-label={
              view.fullscreen ? text("exitFullscreen") : text("fullscreen")
            }
            onClick={() => void actions.toggleFullscreen()}
          />
        </Tooltip>
      </div>
    </header>
  );
}

function PreviewStatus({
  origin,
  previewUnavailable,
  delivery,
  actions,
}: PreviewViewProps) {
  const text = useTranslations("preview");
  const { savedUnavailable, status } = delivery;

  return (
    <>
      {savedUnavailable && <p role="status">{text("savedError")}</p>}
      <p role="status" aria-live="polite">
        {origin
          ? status === "ready"
            ? ""
            : text(status)
          : text("missingOrigin")}
      </p>
      {previewUnavailable && (
        <AdminButton
          type="button"
          variant="ghost"
          onClick={actions.retryPreview}
        >
          {text("retry")}
        </AdminButton>
      )}
    </>
  );
}

function PreviewFrame({
  origin,
  url,
  values,
  saved,
  previewUnavailable,
  view,
  delivery,
}: PreviewViewProps) {
  const text = useTranslations("preview");
  const { previewFrame, retryKey, live } = delivery;

  if (!origin || previewUnavailable || (values && !live && !saved)) {
    return null;
  }

  return (
    <iframe
      key={retryKey}
      ref={previewFrame}
      src={url}
      title={text("frame")}
      className={styles.previewFrame}
      style={{ width: view.width }}
    />
  );
}

function PreviewControls({
  children,
  values,
  saved,
  view,
  delivery,
  actions,
}: PreviewViewProps) {
  const text = useTranslations("preview");

  return (
    <div className={styles.previewControls}>
      {children && (
        <AdminButton
          type="button"
          variant="ghost"
          className="min-[75rem]:hidden"
          onClick={() => view.setMobilePreview(!view.mobilePreview)}
        >
          {view.mobilePreview ? text("showEditor") : text("showPreview")}
        </AdminButton>
      )}
      <Select
        label={text("viewport")}
        value={view.width}
        options={[
          { value: "100%", label: text("desktop") },
          { value: "768px", label: text("tablet") },
          { value: "375px", label: text("mobile") },
        ]}
        onChangeAction={view.setWidth}
      />
      <Select
        label={text("language")}
        value={view.locale}
        options={[
          { value: "en", label: "English" },
          { value: "hu", label: "Magyar" },
        ]}
        onChangeAction={actions.changeLocale}
      />
      {values && <LiveToggle delivery={delivery} disabled={!saved} />}
    </div>
  );
}

function LiveToggle({
  delivery,
  disabled,
}: {
  delivery: LivePreviewDelivery;
  disabled: boolean;
}) {
  const text = useTranslations("preview");
  const { live, setLive } = delivery;

  return (
    <Toggle
      inlineLabel={text("live")}
      checked={live}
      disabled={disabled}
      onChangeAction={setLive}
    />
  );
}
