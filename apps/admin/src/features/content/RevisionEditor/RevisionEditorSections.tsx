import { FaCheck, FaEyeSlash, FaHistory } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminTimestamp } from "@/lib/settings/admin-date-time";
import { AdminAsyncButton, Section } from "@/ui/primitives";

import { RevisionActionButton } from "./RevisionActionButton";
import { revisionActions } from "./RevisionEditor.constants";

import type { RevisionAction, RevisionList } from "./RevisionEditor.types";

type RevisionEntryRecord = RevisionList["revisions"][number];

/** The author of the saved revision that matches the working copy, when one exists. */
function currentAuthorNameOf(revisions: RevisionList) {
  return revisions.revisions.find(
    (revision) =>
      revision.workingVersion === revisions.version &&
      revision.title === revisions.current.title &&
      revision.slug === revisions.current.slug &&
      revision.content === revisions.current.content &&
      revision.excerpt === revisions.current.excerpt &&
      revision.layout === revisions.current.layout &&
      revision.pageDocument === revisions.current.pageDocument,
  )?.authorName;
}

type PendingAction = RevisionAction | null;

export function WorkingCopySection({ revisions }: { revisions: RevisionList }) {
  const translate = useTranslations();
  const currentAuthorName = currentAuthorNameOf(revisions);

  return (
    <Section
      title={translate("revisions.workingCopy")}
      headerAside={
        <span className="admin-revision-version-badge">
          {translate("revisions.workingVersion")} {revisions.version}
        </span>
      }
    >
      <dl className="admin-working-copy-details">
        <div>
          <dt>{translate("revisions.documentTitle")}</dt>
          <dd>{revisions.current.title}</dd>
        </div>
        <div>
          <dt>{translate("revisions.lastModifiedLabel")}</dt>
          <dd>
            <AdminTimestamp value={revisions.current.updatedAt} />
            {currentAuthorName && <span> · {currentAuthorName}</span>}
          </dd>
        </div>
      </dl>
    </Section>
  );
}

export function RevisionTimeline({
  revisions,
  selectedRevisionId,
  busy,
  pending,
  onSelect,
  onAction,
}: {
  revisions: RevisionList;
  selectedRevisionId: string;
  busy: boolean;
  pending: PendingAction;
  onSelect: (id: string) => void;
  onAction: (action: RevisionAction, id: string) => void;
}) {
  const translate = useTranslations();

  return (
    <Section title={translate("revisions.history")}>
      <fieldset disabled={busy} className="admin-revision-timeline">
        <CurrentRevisionEntry revisions={revisions} />
        {revisions.revisions.map((revision, index) => (
          <RevisionEntry
            key={revision.id}
            revision={revision}
            latest={index === 0}
            selected={revision.id === selectedRevisionId}
            busy={busy}
            onSelect={onSelect}
            onAction={onAction}
          />
        ))}
        {revisions.revisions.length > 0 && (
          <PublicationButtons
            canAct={!!selectedRevisionId && !busy}
            pending={pending}
            onAction={(action) => onAction(action, selectedRevisionId)}
          />
        )}
      </fieldset>
      {!revisions.revisions.length && <NoRevisions />}
    </Section>
  );
}

function NoRevisions() {
  const translate = useTranslations();

  return (
    <div className="admin-revision-empty-state">
      <FaHistory aria-hidden="true" />
      <p>{translate("revisions.noSaved")}</p>
      <span>{translate("revisions.savedHint")}</span>
    </div>
  );
}

function CurrentRevisionEntry({ revisions }: { revisions: RevisionList }) {
  const translate = useTranslations();
  const currentAuthorName = currentAuthorNameOf(revisions);

  return (
    <article className="admin-revision-entry admin-current-revision">
      <div className="admin-revision-date">
        <AdminTimestamp value={revisions.current.updatedAt} />
      </div>
      <span className="admin-revision-marker" aria-hidden="true">
        <FaHistory />
      </span>
      <div className="admin-revision-card">
        <div className="admin-revision-card-heading">
          <span>
            {translate("revisions.workingVersion")} {revisions.version}
          </span>
          <span className="admin-revision-current-badge">
            {translate("revisions.currentWorking")}
          </span>
        </div>
        <strong>{revisions.current.title}</strong>
        {currentAuthorName && (
          <span className="admin-revision-author">
            {translate("revisions.modifiedBy")} {currentAuthorName}
          </span>
        )}
      </div>
    </article>
  );
}

function RevisionEntry({
  revision,
  latest,
  selected,
  busy,
  onSelect,
  onAction,
}: {
  revision: RevisionEntryRecord;
  latest: boolean;
  selected: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  onAction: (action: RevisionAction, id: string) => void;
}) {
  return (
    <article className="admin-revision-entry" data-selected={selected}>
      <div className="admin-revision-date">
        <AdminTimestamp value={revision.createdAt} />
      </div>
      <span className="admin-revision-marker" aria-hidden="true">
        <FaHistory />
      </span>
      <RevisionCard
        revision={revision}
        latest={latest}
        selected={selected}
        busy={busy}
        onSelect={onSelect}
        onAction={onAction}
      />
    </article>
  );
}

function RevisionCard({
  revision,
  latest,
  selected,
  busy,
  onSelect,
  onAction,
}: {
  revision: RevisionEntryRecord;
  latest: boolean;
  selected: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  onAction: (action: RevisionAction, id: string) => void;
}) {
  return (
    <div className="admin-revision-card" data-selected={selected}>
      <RevisionSelectLabel
        revision={revision}
        latest={latest}
        selected={selected}
        onSelect={onSelect}
      />
      <div className="admin-revision-actions">
        <RevisionActionButton
          revision={revision}
          action="preview"
          disabled={busy}
          onAction={onAction}
        />
        <RevisionActionButton
          revision={revision}
          action="restore"
          disabled={busy}
          onAction={onAction}
        />
      </div>
    </div>
  );
}

function RevisionSelectLabel({
  revision,
  latest,
  selected,
  onSelect,
}: {
  revision: RevisionEntryRecord;
  latest: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const translate = useTranslations();

  return (
    <label className="admin-revision-select">
      <input
        type="radio"
        name="saved-revision"
        aria-label={translate("revisions.selectNamed", {
          version: revision.workingVersion,
          title: revision.title,
        })}
        checked={selected}
        onChange={() => onSelect(revision.id)}
      />
      <span className="admin-revision-card-copy">
        <span className="admin-revision-card-heading">
          <span>
            {translate("revisions.revision")} {revision.workingVersion}
          </span>
          {latest && (
            <span className="admin-revision-latest">
              {translate("revisions.latestSaved")}
            </span>
          )}
        </span>
        <strong>{revision.title}</strong>
        <span className="admin-revision-slug">/{revision.slug}</span>
        {revision.authorName && (
          <span className="admin-revision-author">
            {translate("revisions.by")} {revision.authorName}
          </span>
        )}
      </span>
    </label>
  );
}

function PublicationButtons({
  canAct,
  pending,
  onAction,
}: {
  canAct: boolean;
  pending: PendingAction;
  onAction: (action: "publish" | "unpublish") => void;
}) {
  const translate = useTranslations();

  return (
    <div className="flex flex-wrap gap-2">
      <AdminAsyncButton
        className="min-w-0 max-w-full"
        color="primary"
        disabled={!canAct}
        loading={pending === "publish"}
        onClick={() => onAction("publish")}
      >
        <FaCheck aria-hidden="true" />
        {translate(revisionActions.publish.label)}
      </AdminAsyncButton>
      <AdminAsyncButton
        className="min-w-0 max-w-full"
        variant="ghost"
        color="neutral"
        disabled={!canAct}
        loading={pending === "unpublish"}
        onClick={() => onAction("unpublish")}
      >
        <FaEyeSlash aria-hidden="true" />
        {translate(revisionActions.unpublish.label)}
      </AdminAsyncButton>
    </div>
  );
}
