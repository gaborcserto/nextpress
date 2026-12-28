import { canonicalEditorialJson } from "@nextpress/shared/editorial-contracts";
import { WorkingAggregateEditSchema } from "@nextpress/shared/working-aggregate";

import {
  PrivateDraftRequestError,
  requestPrivateDraft,
} from "./private-draft.client";

import type { HomepagePublicationNotice } from "@nextpress/shared/revisions";
import type {
  WorkingAggregateEnvelope,
  WorkingAggregate,
  WorkingAggregateSave,
  WorkingPatch,
} from "@nextpress/shared/working-aggregate";

import type { AdminMessageKey } from "@/lib/i18n/messages";

export type PrivateDraftState = {
  phase: "saved" | "unsaved" | "saving" | "error" | "conflict";
  dirty: boolean;
  pending: boolean;
  message: AdminMessageKey | "";
  version: number;
  savedAt: string | null;
  snapshot: WorkingAggregate;
  // What the last acknowledged save removed from a Homepage composition; null when nothing was removed.
  homepagePublication: HomepagePublicationNotice | null;
};

type SaveOperation =
  | "SAVE"
  | "RESET"
  | "RESTORE"
  | "RESTORE_LEGACY"
  | "PUBLISH"
  | "UNPUBLISH"
  | "SCHEDULE"
  | "CANCEL_SCHEDULE";

type AttemptRequest = {
  operation: SaveOperation;
  restoreVersion?: number;
  legacyRevisionId?: string;
  scheduledFor?: string;
};

type Attempt<T> = {
  command: WorkingAggregateSave;
  values: T;
  patch: WorkingPatch;
  retries: number;
};
type Transport = typeof requestPrivateDraft;

const PUBLICATION_OPERATIONS = [
  "PUBLISH",
  "UNPUBLISH",
  "SCHEDULE",
  "CANCEL_SCHEDULE",
];

/** Retry delay for a failed autosave, and the debounce after an edit. */
const AUTOSAVE_DELAY_MS = 1000;
const RETRY_DELAY_MS = 2000;
const MAX_RETRIES = 2;

/**
 * True when the live source has moved on since the draft was based on it. The draft must then be
 * reviewed or reset before it can be saved, so the editor blocks saves until that happens.
 */
export function sourceChangedSince(draft: WorkingAggregateEnvelope): boolean {
  return (
    draft.currentSourceVersion !== undefined &&
    draft.currentSourceVersion !== draft.sourceVersion
  );
}

function isPublicationOperation(operation: string | undefined): boolean {
  return PUBLICATION_OPERATIONS.includes(operation ?? "");
}

/** Operations that replace the editor's values with server state and therefore block further edits. */
function isBlockingOperation(operation: string | undefined): boolean {
  return (
    operation === "RESET" ||
    operation === "RESTORE" ||
    operation === "RESTORE_LEGACY" ||
    isPublicationOperation(operation)
  );
}

function privateDraftFailure(error: unknown): AdminMessageKey {
  if (!(error instanceof PrivateDraftRequestError)) {
    return "drafts.saveUncertain";
  }

  switch (error.code) {
    case "SOURCE_VERSION_CONFLICT":
      return "drafts.sourceConflict";
    case "DRAFT_VERSION_CONFLICT":
      return "drafts.versionConflict";
    case "HOMEPAGE_CONFLICT":
      return "drafts.homepageConflict";
    case "REFERENCE_CONFLICT":
      return "drafts.referenceConflict";
    case "REQUEST_REUSE_CONFLICT":
      return "drafts.requestConflict";
    case "IDENTITY_CONFLICT":
      return "drafts.identityConflict";
    case "PRIVATE_DRAFT_DISABLED":
      return "drafts.editingDisabled";
    default:
      if ([401, 403, 404].includes(error.status)) {
        return "drafts.accessChanged";
      }

      return "drafts.saveRefused";
  }
}

/** One editor session, one durable command at a time; accepted responses never replace local values. */
export class PrivateDraftController<T> {
  private draft: WorkingAggregateEnvelope;
  private current: { values: T; patch: WorkingPatch };
  private acknowledged: { values: T; patch: WorkingPatch };
  private attempt: Attempt<T> | null = null;
  private flight: Promise<boolean> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  private disposed = false;
  private blocked = false;
  private reloading = false;
  private state: PrivateDraftState;

  constructor(
    draft: WorkingAggregateEnvelope,
    values: T,
    patch: WorkingPatch,
    private transport: Transport = requestPrivateDraft,
  ) {
    this.draft = draft;
    this.current = this.acknowledged = { values, patch };
    this.state = {
      phase: "saved",
      dirty: false,
      pending: false,
      message: "",
      version: draft.version,
      savedAt: draft.aggregate.savedAt ?? null,
      snapshot: draft.aggregate,
      // A reload after a Homepage publish carries its notice, so the editor still explains what was removed.
      homepagePublication: draft.homepagePublication ?? null,
    };

    if (sourceChangedSince(draft)) {
      this.blocked = true;
      this.state = {
        ...this.state,
        phase: "conflict",
        dirty: true,
        message: privateDraftFailure(
          new PrivateDraftRequestError(409, "SOURCE_VERSION_CONFLICT"),
        ),
      };
    }
  }

  /** The notice of the last acknowledged Homepage publish, or null when nothing was removed. */
  lastPublicationNotice() {
    return this.state.homepagePublication;
  }

  authorName() {
    return this.draft.authorName ?? null;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = () => this.state;

  acknowledgedValues() {
    return this.acknowledged.values;
  }

  private publish(change: Partial<PrivateDraftState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  private scheduleSave(delayMs: number) {
    this.timer = setTimeout(() => {
      void this.save();
    }, delayMs);
  }

  hasLocalChanges() {
    return (
      canonicalEditorialJson(this.current.patch) !==
      canonicalEditorialJson(this.acknowledged.patch)
    );
  }

  update(values: T, patch: WorkingPatch) {
    this.current = { values, patch };
    const dirty = this.hasLocalChanges();
    this.publish({ dirty: dirty || this.attempt !== null });

    if (
      this.flight ||
      this.attempt ||
      this.blocked ||
      this.disposed ||
      this.reloading
    ) {
      return;
    }

    clearTimeout(this.timer);
    this.publish({ phase: dirty ? "unsaved" : "saved", message: "" });

    if (dirty) {
      this.scheduleSave(AUTOSAVE_DELAY_MS);
    }
  }

  save(
    operation: SaveOperation = "SAVE",
    restoreVersion?: number,
    legacyRevisionId?: string,
    scheduledFor?: string,
  ): Promise<boolean> {
    const reset = operation === "RESET";
    const restore = operation === "RESTORE" || operation === "RESTORE_LEGACY";
    const publication = isPublicationOperation(operation);

    if (this.disposed || this.reloading || (this.blocked && !reset)) {
      return Promise.resolve(false);
    }

    if (
      operation !== "SAVE" &&
      (this.hasLocalChanges() ||
        this.attempt ||
        this.flight ||
        (publication && this.draft.version === 0))
    ) {
      return Promise.resolve(false);
    }

    if (this.flight) {
      return this.flight;
    }

    clearTimeout(this.timer);

    if (!this.attempt) {
      if (
        !reset &&
        !restore &&
        !publication &&
        !this.hasLocalChanges() &&
        this.draft.version > 0
      ) {
        return Promise.resolve(true);
      }

      const attempt = this.createAttempt({
        operation,
        restoreVersion,
        legacyRevisionId,
        scheduledFor,
      });

      if (!attempt) {
        return this.rejectInvalidPatch();
      }

      this.attempt = attempt;
    }

    return this.startFlight(this.attempt);
  }

  private rejectInvalidPatch(): Promise<boolean> {
    this.publish({
      phase: "error",
      message: "drafts.requiredFields",
      dirty: true,
    });

    return Promise.resolve(false);
  }

  private startFlight(attempt: Attempt<T>): Promise<boolean> {
    this.publish({ phase: "saving", pending: true, dirty: true, message: "" });
    this.flight = this.send(attempt).finally(() => {
      this.flight = null;
    });

    return this.flight;
  }

  /** The command for the next durable write, or null when its patch does not validate. */
  private createAttempt({
    operation,
    restoreVersion,
    legacyRevisionId,
    scheduledFor,
  }: AttemptRequest): Attempt<T> | null {
    const reset = operation === "RESET";
    const restore = operation === "RESTORE" || operation === "RESTORE_LEGACY";
    const publication = isPublicationOperation(operation);
    const parsed = WorkingAggregateEditSchema.shape.patch.safeParse(
      reset || restore || publication ? {} : this.changedPatch(),
    );

    if (!parsed.success) {
      return null;
    }

    return {
      values: this.current.values,
      patch: this.current.patch,
      retries: 0,
      command: {
        pageId: this.draft.aggregate.pageId,
        requestId: crypto.randomUUID(),
        expectedDraftVersion: this.draft.version,
        expectedSourceVersion: reset
          ? (this.draft.currentSourceVersion ?? this.draft.sourceVersion)
          : this.draft.sourceVersion,
        edit: {
          expectedVersion: this.draft.aggregate.baseVersion,
          expectedFingerprint: this.draft.aggregate.baseFingerprint,
          patch: parsed.data,
        },
        ...(reset ? { operation: "RESET" as const } : {}),
        ...(operation === "RESTORE" ? { operation, restoreVersion } : {}),
        ...(operation === "RESTORE_LEGACY"
          ? { operation, legacyRevisionId }
          : {}),
        ...(publication && operation !== "SAVE" ? { operation } : {}),
        ...(operation === "SCHEDULE" ? { scheduledFor } : {}),
      },
    };
  }

  /** The fields that differ from the last acknowledged server state. */
  private changedPatch() {
    return Object.fromEntries(
      Object.entries(this.current.patch).filter(
        ([key, value]) =>
          !Object.hasOwn(this.acknowledged.patch, key) ||
          canonicalEditorialJson(value) !==
            canonicalEditorialJson(Reflect.get(this.acknowledged.patch, key)),
      ),
    );
  }

  private async send(attempt: Attempt<T>): Promise<boolean> {
    try {
      const result = await this.transport(
        attempt.command.pageId,
        attempt.command,
      );

      if (this.disposed) {
        return false;
      }

      this.draft = result;

      if (isBlockingOperation(attempt.command.operation)) {
        return this.acknowledgeOperation(result, attempt.command.operation);
      }

      return this.acknowledgeSave(attempt, result);
    } catch (error) {
      if (this.disposed) {
        return false;
      }

      return this.failSend(attempt, error);
    }
  }

  private acknowledgeOperation(
    result: WorkingAggregateEnvelope,
    operation: string | undefined,
  ): true {
    this.attempt = null;
    this.blocked = true;
    this.publish({
      phase: "conflict",
      dirty: true,
      pending: false,
      version: result.version,
      savedAt: result.aggregate.savedAt ?? null,
      snapshot: result.aggregate,
      homepagePublication: result.homepagePublication ?? null,
      message: isPublicationOperation(operation)
        ? "drafts.publicationAcknowledged"
        : "drafts.recoveryAcknowledged",
    });

    return true;
  }

  private acknowledgeSave(
    attempt: Attempt<T>,
    result: WorkingAggregateEnvelope,
  ): true {
    this.acknowledged = { values: attempt.values, patch: attempt.patch };
    this.attempt = null;
    const dirty = this.hasLocalChanges();
    this.publish({
      phase: dirty ? "unsaved" : "saved",
      dirty,
      pending: false,
      version: result.version,
      savedAt: result.aggregate.savedAt ?? null,
      snapshot: result.aggregate,
      homepagePublication: result.homepagePublication ?? null,
      message: "",
    });

    if (dirty) {
      this.scheduleSave(AUTOSAVE_DELAY_MS);
    }

    return true;
  }

  private failSend(attempt: Attempt<T>, error: unknown): false {
    const initialAdmissionRefusal =
      error instanceof PrivateDraftRequestError &&
      error.code === "PRIVATE_DRAFT_DISABLED" &&
      attempt.retries === 0;
    const transient =
      !initialAdmissionRefusal &&
      (!(error instanceof PrivateDraftRequestError) ||
        error.status >= 500 ||
        error.code === "TRANSACTION_RETRY_REQUIRED");

    if (!transient) {
      this.attempt = null;
      this.blocked =
        error instanceof PrivateDraftRequestError &&
        ([401, 403, 404, 409].includes(error.status) ||
          error.code === "PRIVATE_DRAFT_DISABLED");
    }

    this.publish({
      phase: this.blocked ? "conflict" : "error",
      dirty: true,
      pending: transient,
      message: privateDraftFailure(error),
    });

    if (transient && attempt.retries < MAX_RETRIES) {
      attempt.retries += 1;
      this.scheduleSave(attempt.retries * RETRY_DELAY_MS);
    }

    return false;
  }

  discardLocal(): T | null {
    if (this.flight || this.attempt || this.reloading) {
      return null;
    }

    clearTimeout(this.timer);
    this.current = this.acknowledged;
    this.publish({
      dirty: this.blocked,
      phase: this.blocked ? "conflict" : "saved",
    });

    return this.acknowledged.values;
  }

  async reload(load: (canApply: () => boolean) => Promise<void>) {
    if (this.flight || this.attempt || this.reloading || this.disposed) {
      throw new Error("Resolve the outstanding operation before reloading");
    }

    const current = this.current;
    this.reloading = true;
    clearTimeout(this.timer);

    try {
      await load(() => !this.disposed && this.current === current);
    } catch (error) {
      this.reloading = false;

      if (!this.blocked && this.hasLocalChanges()) {
        this.update(this.current.values, this.current.patch);
      }

      throw error;
    }
  }

  activate() {
    this.disposed = false;
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
    this.listeners.clear();
  }
}
