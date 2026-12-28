import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import {
  PrivateDraftController,
  sourceChangedSince,
} from "./private-draft-controller";
import { homepagePublicationMessage } from "../editor/homepage-notice";

import type {
  HomepagePublicationNotice,
  LivePreviewSnapshot,
} from "@nextpress/shared/revisions";
import type {
  WorkingAggregateEnvelope,
  WorkingPatch,
} from "@nextpress/shared/working-aggregate";
import type { Dispatch, SetStateAction } from "react";

import type { PageFormValues, PostFormValues } from "../editor/contracts";

export type PrivateEditing = {
  draft: WorkingAggregateEnvelope;
  reloadAction: (
    canApply: () => boolean,
    acceptedVersion?: number,
    homepagePublication?: HomepagePublicationNotice | null,
  ) => Promise<void>;
  offerRecovery: boolean;
};

type FormValues = PageFormValues | PostFormValues;

export function usePrivateDraft<T extends FormValues>(
  values: T,
  setValues: Dispatch<SetStateAction<T>>,
  formPatch: (values: T) => WorkingPatch,
  editing?: PrivateEditing,
) {
  const [contentKey, setContentKey] = useState(0);
  const [recovering, setRecovering] = useState(editing?.offerRecovery ?? false);
  const { controller, state } = usePrivateDraftStore(
    values,
    formPatch,
    editing,
  );
  const snapshot = state?.snapshot;
  const acknowledgedValues = controller?.acknowledgedValues();
  const authorName = controller?.authorName() ?? null;
  const savedPreview = useMemo(
    () => savedPreviewOf(snapshot, acknowledgedValues, authorName),
    [snapshot, acknowledgedValues, authorName],
  );

  if (!controller || !state || !editing || !savedPreview) {
    return null;
  }

  const { snapshot: acknowledged, ...saveState } = state;

  return {
    ...saveState,
    homepageNotice: homepagePublicationMessage(saveState.homepagePublication),
    contentKey,
    recovering,
    recover: () => setRecovering(false),
    sourceChanged: sourceChangedSince(editing.draft),
    savedPreview,
    publicState: acknowledged.publicState,
    pendingPrivateChanges:
      state.dirty ||
      state.version > editing.draft.version ||
      editing.draft.pendingPrivateChanges === true,
    history: editing.draft.history ?? [],
    legacyHistory: editing.draft.legacyHistory ?? [],
    release: acknowledged.release,
    ...localDraftCommands({
      controller,
      values,
      formPatch,
      setValues,
      setContentKey,
    }),
    ...reloadingCommands(controller, editing),
  };
}

/** Owns one editor session's controller and subscribes the editor to its saved state. */
function usePrivateDraftStore<T extends FormValues>(
  values: T,
  formPatch: (values: T) => WorkingPatch,
  editing: PrivateEditing | undefined,
) {
  const [controller] = useState(() =>
    editing
      ? new PrivateDraftController(editing.draft, values, formPatch(values))
      : null,
  );
  const state = useSyncExternalStore(
    controller?.subscribe ?? (() => () => {}),
    controller?.snapshot ?? (() => null),
    controller?.snapshot ?? (() => null),
  );

  useEffect(() => {
    controller?.activate();

    return () => controller?.dispose();
  }, [controller]);

  useEffect(() => {
    controller?.update(values, formPatch(values));
  }, [controller, values, formPatch]);

  return { controller, state };
}

/** Saves and discards that only touch the editor's local values and the controller. */
function localDraftCommands<T extends FormValues>({
  controller,
  values,
  formPatch,
  setValues,
  setContentKey,
}: {
  controller: PrivateDraftController<T>;
  values: T;
  formPatch: (values: T) => WorkingPatch;
  setValues: Dispatch<SetStateAction<T>>;
  setContentKey: Dispatch<SetStateAction<number>>;
}) {
  return {
    save: () => {
      controller.update(values, formPatch(values));

      return controller.save();
    },
    discardLocal: () => {
      const saved = controller.discardLocal();

      if (saved) {
        setValues(saved);
        setContentKey((key) => key + 1);
      }
    },
  };
}

/** Publication, restore and discard commands; each reloads the editor only after the server acknowledges it. */
function reloadingCommands<T>(
  controller: PrivateDraftController<T>,
  editing: PrivateEditing,
) {
  const reload = (
    acceptedVersion?: number,
    homepagePublication?: HomepagePublicationNotice | null,
  ) =>
    controller.reload((canApply) =>
      editing.reloadAction(canApply, acceptedVersion, homepagePublication),
    );

  return {
    reload: () => reload(),
    publication: (
      operation: "PUBLISH" | "UNPUBLISH" | "SCHEDULE" | "CANCEL_SCHEDULE",
      scheduledFor?: string,
    ) =>
      reloadAfterAcknowledgement(
        controller,
        reload,
        controller.save(operation, undefined, undefined, scheduledFor),
        "Publication command was not acknowledged; check status before retrying",
      ),
    reset: () =>
      reloadAfterAcknowledgement(
        controller,
        reload,
        controller.save("RESET"),
        "Private discard was not acknowledged",
      ),
    restore: (version: number) =>
      reloadAfterAcknowledgement(
        controller,
        reload,
        controller.save("RESTORE", version),
        "Private restore was not acknowledged",
      ),
    restoreLegacy: (id: string) =>
      reloadAfterAcknowledgement(
        controller,
        reload,
        controller.save("RESTORE_LEGACY", undefined, id),
        "Legacy restore was not acknowledged",
      ),
  };
}

function savedPreviewOf(
  snapshot: WorkingAggregateEnvelope["aggregate"] | undefined,
  acknowledgedValues: FormValues | undefined,
  authorName: string | null,
): LivePreviewSnapshot | null {
  if (!snapshot) {
    return null;
  }

  const { fields, relationships } = snapshot.snapshot;

  return {
    title: fields.title,
    publishedAt:
      snapshot.release?.state === "PENDING"
        ? snapshot.release.scheduledFor
        : snapshot.publicState.publishedAt,
    slug: fields.slug,
    content: fields.content,
    excerpt: fields.excerpt,
    layout: fields.layout,
    pageDocument: snapshot.rawPageDocument,
    cover: relationships.coverId
      ? { id: relationships.coverId, url: `/media/${relationships.coverId}` }
      : null,
    gallery: relationships.gallery
      .slice(0, 48)
      .map(({ mediaId: id }) => ({ id, url: `/media/${id}` })),
    listingTagSlug:
      acknowledgedValues && "type" in acknowledgedValues
        ? (acknowledgedValues.listingTag?.slug ?? null)
        : null,
    author: authorName ? { name: authorName } : null,
    taxonomies:
      acknowledgedValues && "tags" in acknowledgedValues
        ? [
            ...acknowledgedValues.tags.map(({ slug, name }) => ({
              type: "TAG" as const,
              slug,
              name,
            })),
            ...("categories" in acknowledgedValues
              ? (acknowledgedValues.categories ?? [])
              : []
            ).map(({ slug, name }) => ({
              type: "CATEGORY" as const,
              slug,
              name,
            })),
          ]
        : undefined,
  };
}

/** Reloads the editor after an accepted command; a refused command throws so the caller can report it. */
async function reloadAfterAcknowledgement<T>(
  controller: PrivateDraftController<T>,
  reload: (
    acceptedVersion?: number,
    homepagePublication?: HomepagePublicationNotice | null,
  ) => Promise<void>,
  save: Promise<boolean>,
  refusalMessage: string,
) {
  if (!(await save)) {
    throw new Error(refusalMessage);
  }

  if (!controller.hasLocalChanges()) {
    await reload(
      controller.snapshot().version,
      controller.lastPublicationNotice(),
    );
  }
}

export type PrivateDraftControls = NonNullable<
  ReturnType<typeof usePrivateDraft>
>;
