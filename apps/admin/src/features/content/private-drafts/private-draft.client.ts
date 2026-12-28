import { WorkingAggregateEnvelopeSchema } from "@nextpress/shared/working-aggregate";

import { apiFetch } from "@/lib/api";

import { normalizeSlateValue } from "../editor/editor";

import type {
  WorkingAggregateEnvelope,
  WorkingAggregateSave,
} from "@nextpress/shared/working-aggregate";

import type { PageFormValues, PostFormValues } from "../editor/contracts";

export class PrivateDraftRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

const inFlightAdmissions = new Map<string, Promise<WorkingAggregateEnvelope>>();

/**
 * React Strict Mode runs mount effects twice in development. Sharing the in-flight admission
 * request for a record sends one check per editor mount; each new mount still checks again.
 */
export function requestPrivateDraftAdmission(id: string) {
  let request = inFlightAdmissions.get(id);

  if (!request) {
    request = requestPrivateDraft(id).finally(() => {
      inFlightAdmissions.delete(id);
    });
    inFlightAdmissions.set(id, request);
  }

  return request;
}

export async function requestPrivateDraft(
  id: string,
  command?: WorkingAggregateSave,
) {
  const { pageId: _pageId, ...body } = command ?? {};

  const response = await apiFetch(
    `/api/private-drafts/${encodeURIComponent(id)}`,
    {
      method: command ? "PUT" : "GET",
      cache: "no-store",
      ...(command
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    },
  );

  const data: unknown = await response.json();

  if (!response.ok) {
    const code =
      typeof data === "object" &&
      data !== null &&
      "code" in data &&
      typeof data.code === "string"
        ? data.code
        : "REQUEST_FAILED";
    throw new PrivateDraftRequestError(response.status, code);
  }

  const draft = WorkingAggregateEnvelopeSchema.parse(data);

  if (
    draft.aggregate.pageId !== id ||
    (command && draft.version !== command.expectedDraftVersion + 1)
  ) {
    throw new Error("Unexpected private draft response identity or version");
  }

  return draft;
}

/** The snapshot stores taxonomy IDs; the server sends their names with the envelope. */
function taxonomyValues(draft: WorkingAggregateEnvelope, ids: string[]) {
  return ids.map(
    (id) =>
      draft.taxonomyLabels?.find((taxonomy) => taxonomy.id === id) ?? {
        id,
        name: id,
        slug: id,
      },
  );
}

/** The snapshot stores media IDs; the server sends their metadata with the envelope. */
function mediaValue(draft: WorkingAggregateEnvelope, id: string) {
  return (
    draft.mediaLabels?.find((media) => media.id === id) ?? {
      id,
      url: `/media/${id}`,
    }
  );
}

function commonValues(draft: WorkingAggregateEnvelope) {
  const { fields, relationships } = draft.aggregate.snapshot;

  return {
    id: draft.aggregate.pageId,
    title: fields.title,
    slug: fields.slug,
    content: normalizeSlateValue(fields.content),
    status: draft.aggregate.publicState.status,
    publishedAt: draft.aggregate.publicState.publishedAt,
    authorName: draft.authorName ?? null,
    tags: taxonomyValues(draft, relationships.tagIds),
  };
}

export function privatePageValues(
  draft: WorkingAggregateEnvelope,
): PageFormValues {
  const { fields, relationships } = draft.aggregate.snapshot;

  return {
    ...commonValues(draft),
    type: fields.layout,
    excerpt: normalizeSlateValue(fields.excerpt),
    homepageComposition: fields.homepageComposition,
    cover: relationships.coverId
      ? mediaValue(draft, relationships.coverId)
      : null,
    gallery: relationships.gallery.map(({ mediaId }) =>
      mediaValue(draft, mediaId),
    ),
    parentId: fields.parentId,
    inHeaderMenu: fields.inHeaderMenu,
    inFooterMenu: fields.inFooterMenu,
    listingKind: fields.listingKind,
    listingTaxonomyId: fields.listingTaxonomyId,
    listingTag: draft.taxonomyLabels?.find(
      (tag) => tag.id === fields.listingTaxonomyId,
    ),
    eventStart: fields.eventStart,
    eventEnd: fields.eventEnd,
    eventLocation: fields.eventLocation,
    registrationUrl: fields.registrationUrl,
    redirectTo: fields.redirectTo,
  };
}

export function privatePostValues(
  draft: WorkingAggregateEnvelope,
): PostFormValues {
  return {
    ...commonValues(draft),
    excerpt: normalizeSlateValue(draft.aggregate.snapshot.fields.excerpt),
    categories: taxonomyValues(
      draft,
      draft.aggregate.snapshot.relationships.categoryIds,
    ),
    cover: draft.aggregate.snapshot.relationships.coverId
      ? mediaValue(draft, draft.aggregate.snapshot.relationships.coverId)
      : null,
  };
}
