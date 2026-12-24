"use client";

import { readRichContent } from "@nextpress/shared/content";
import {
  RevisionActionResponseSchema,
  RevisionInputSchema,
  RevisionListSchema,
  RevisionRecordSchema,
} from "@nextpress/shared/revisions";
import { useCallback, useEffect, useRef, useState } from "react";
import { FaArrowLeft, FaSave } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminAsyncButton, Section } from "@/ui/primitives";
import { LinkButton } from "@/ui/primitives/Buttons";
import { AdminPageLayout } from "@/ui/shell";

import { revisionActions } from "./RevisionEditor.constants";
import { RevisionTimeline, WorkingCopySection } from "./RevisionEditorSections";
import { homepagePublicationMessage } from "../editor/homepage-notice";
import LivePreview from "../LivePreview/LivePreview";

import type { AdminMessageKey } from "@/lib/i18n/messages";

import type {
  RevisionAction,
  RevisionEditorProps,
  RevisionList,
  RevisionRecord,
} from "./RevisionEditor.types";

type PendingAction = RevisionAction | null;

/** Revision history for a page: the working copy, saved revisions and their preview, publish and restore actions. */
export default function RevisionEditor({
  pageId,
  kind = "pages",
}: RevisionEditorProps) {
  const translate = useTranslations();
  const state = useRevisionState(pageId);
  const { revisions, pending, preview } = state;
  const busy = pending !== null;

  const perform = (
    action: RevisionAction,
    revisionId = state.selectedRevisionId,
  ) =>
    performRevisionAction({ pageId, revisions, action, revisionId, ui: state });

  return (
    <AdminPageLayout
      title={translate("revisions.working")}
      description={translate("revisions.description")}
      actions={
        <RevisionPageActions
          kind={kind}
          pageId={pageId}
          hasRevisions={!!revisions}
          busy={busy}
          pending={pending}
          onSave={() => void perform("save")}
        />
      }
    >
      <RevisionStatus
        message={state.message}
        failureDetail={state.failureDetail}
      />
      {revisions && (
        <RevisionLayout
          revisions={revisions}
          state={state}
          busy={busy}
          pending={pending}
          onAction={(action, id) => void perform(action, id)}
        />
      )}
      {preview && <RevisionPreview kind={kind} record={preview} />}
    </AdminPageLayout>
  );
}

function RevisionPageActions({
  kind,
  pageId,
  hasRevisions,
  busy,
  pending,
  onSave,
}: {
  kind: RevisionEditorProps["kind"];
  pageId: string;
  hasRevisions: boolean;
  busy: boolean;
  pending: PendingAction;
  onSave: () => void;
}) {
  const translate = useTranslations();

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <LinkButton href={`/admin/${kind}/${pageId}`} variant="ghost">
        <FaArrowLeft aria-hidden="true" />
        {translate("revisions.backToEditor")}
      </LinkButton>
      {hasRevisions && (
        <AdminAsyncButton
          type="button"
          color="primary"
          disabled={busy}
          loading={pending === "save"}
          onClick={onSave}
        >
          <FaSave aria-hidden="true" />
          {translate("revisions.saveWorking")}
        </AdminAsyncButton>
      )}
    </div>
  );
}

function RevisionLayout({
  revisions,
  state,
  busy,
  pending,
  onAction,
}: {
  revisions: RevisionList;
  state: ReturnType<typeof useRevisionState>;
  busy: boolean;
  pending: PendingAction;
  onAction: (action: RevisionAction, id: string) => void;
}) {
  return (
    <div className="admin-revisions-layout">
      <WorkingCopySection revisions={revisions} />
      <RevisionTimeline
        revisions={revisions}
        selectedRevisionId={state.selectedRevisionId}
        busy={busy}
        pending={pending}
        onSelect={state.selectRevision}
        onAction={onAction}
      />
    </div>
  );
}

function RevisionPreview({
  kind,
  record,
}: {
  kind: RevisionEditorProps["kind"];
  record: RevisionRecord;
}) {
  const translate = useTranslations();

  return (
    <Section title={translate("revisions.preview")} desc={record.title}>
      <LivePreview kind={kind} key={record.id} snapshot={record} />
    </Section>
  );
}

/** Loads the page's revisions and owns the view state that the actions update. */
function useRevisionState(pageId: string) {
  const [revisions, setRevisions] = useState<RevisionList | null>(null);
  const [selectedRevisionId, setSelectedRevisionId] = useState("");
  const [message, setMessage] = useState<AdminMessageKey | null>(
    "revisions.loading",
  );
  const [failureDetail, setFailureDetail] = useState<AdminMessageKey | null>(
    null,
  );
  const [pending, setPending] = useState<PendingAction>(null);
  const activeAction = useRef(false);
  const [preview, setPreview] = useState<RevisionRecord | null>(null);

  const showRevisions = useCallback((data: RevisionList) => {
    setRevisions(data);
    setSelectedRevisionId(data.revisions[0]?.id ?? "");
  }, []);

  useRevisionLoader(pageId, showRevisions, setMessage);

  return {
    revisions,
    selectedRevisionId,
    message,
    failureDetail,
    pending,
    preview,
    activeAction,
    setPending,
    setMessage,
    setFailureDetail,
    setPreview,
    showRevisions,
    selectRevision: (id: string) => {
      setSelectedRevisionId(id);
      setPreview(null);
    },
  };
}

function useRevisionLoader(
  pageId: string,
  showRevisions: (data: RevisionList) => void,
  setMessage: (message: AdminMessageKey | null) => void,
) {
  useEffect(() => {
    const controller = new AbortController();
    void loadRevisions(pageId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          showRevisions(data);
          setMessage(null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMessage("revisions.loadError");
        }
      });

    return () => controller.abort();
  }, [pageId, showRevisions, setMessage]);
}

type RevisionUi = {
  activeAction: { current: boolean };
  setPending: (action: PendingAction) => void;
  setMessage: (message: AdminMessageKey | null) => void;
  setFailureDetail: (detail: AdminMessageKey | null) => void;
  setPreview: (preview: RevisionRecord | null) => void;
  showRevisions: (data: RevisionList) => void;
};

/** Runs one revision action and reports its outcome through the view state. */
async function performRevisionAction({
  pageId,
  revisions,
  action,
  revisionId,
  ui,
}: {
  pageId: string;
  revisions: RevisionList | null;
  action: RevisionAction;
  revisionId: string;
  ui: RevisionUi;
}) {
  if (!revisions || ui.activeAction.current) {
    return;
  }

  const feedback = revisionActions[action];

  ui.activeAction.current = true;
  ui.setPending(action);
  ui.setFailureDetail(null);
  ui.setMessage(null);

  try {
    if (action === "preview") {
      await showPreview(pageId, revisionId, ui);

      return;
    }

    const response = await sendRevisionAction(
      pageId,
      revisions,
      action,
      revisionId,
    );

    if (!response.ok) {
      ui.setMessage(feedback.error);
      ui.setFailureDetail(
        response.status === 409 ? "revisions.conflict" : "revisions.checkInput",
      );

      return;
    }

    const homepageMessage =
      action === "publish"
        ? homepagePublicationMessage(await readHomepagePublication(response))
        : null;

    ui.showRevisions(await loadRevisions(pageId));
    ui.setPreview(null);
    ui.setMessage(homepageMessage ?? feedback.success);
  } catch {
    ui.setMessage(feedback.error);
  } finally {
    ui.activeAction.current = false;
    ui.setPending(null);
  }
}

/** Fetches the preview of one saved revision, or reports that it cannot be shown. */
async function showPreview(pageId: string, revisionId: string, ui: RevisionUi) {
  const feedback = revisionActions.preview;
  const record = await fetchPreview(pageId, revisionId);

  if (!record) {
    ui.setMessage(feedback.error);
    ui.setFailureDetail("revisions.previewUnavailable");

    return;
  }

  ui.setPreview(record);
  ui.setMessage(feedback.success);
}

/** The page's revisions and the working copy, fetched without caching. */
async function loadRevisions(pageId: string, signal?: AbortSignal) {
  const response = await fetch(`/api/pages/${pageId}/revisions`, {
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new Error("revisions.loadError");
  }

  return RevisionListSchema.parse(await response.json());
}

/** The saved revision's full record, or null when the server refuses the preview. */
async function fetchPreview(
  pageId: string,
  revisionId: string,
): Promise<RevisionRecord | null> {
  const response = await fetch(
    `/api/pages/${pageId}/revisions?revisionId=${encodeURIComponent(revisionId)}`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    return null;
  }

  return RevisionRecordSchema.parse(await response.json());
}

/** The Homepage publication notice of a revision action response; null when the body does not carry one. */
async function readHomepagePublication(response: Response) {
  const body = await response.json().catch(() => null);
  const parsed = RevisionActionResponseSchema.safeParse(body);

  return parsed.success ? parsed.data.homepagePublication : null;
}

/** Saving copies the working copy into history; publish, unpublish and restore act on a chosen revision. */
function sendRevisionAction(
  pageId: string,
  revisions: RevisionList,
  action: RevisionAction,
  revisionId: string,
) {
  const body =
    action === "save"
      ? buildRevisionInput(revisions)
      : { expectedVersion: revisions.version, revisionId, action };

  return fetch(`/api/pages/${pageId}/revisions`, {
    method: action === "save" ? "POST" : "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function buildRevisionInput(revisions: RevisionList) {
  const source = revisions.current;

  return RevisionInputSchema.parse({
    slug: source.slug,
    layout: source.layout,
    expectedVersion: revisions.version,
    title: source.title,
    content: JSON.stringify(readRichContent(source.content)),
    excerpt: JSON.stringify(readRichContent(source.excerpt)),
    pageDocument: source.pageDocument ? JSON.parse(source.pageDocument) : null,
  });
}

function RevisionStatus({
  message,
  failureDetail,
}: {
  message: AdminMessageKey | null;
  failureDetail: AdminMessageKey | null;
}) {
  const translate = useTranslations();

  return (
    <p role="status" className="text-sm text-(--text-muted) empty:hidden">
      {message && failureDetail
        ? translate("revisions.failureDetail", {
            summary: translate(message),
            detail: translate(failureDetail),
          })
        : message
          ? translate(message)
          : null}
    </p>
  );
}
