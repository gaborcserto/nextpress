import {
  richContentDocumentIds,
  richContentMediaIds,
} from "@nextpress/shared/content";
import { HomepageSettingsSchema } from "@nextpress/shared/homepage-settings";
import { createHash } from "node:crypto";

import type { EditorialSnapshot } from "@nextpress/shared/editorial-contracts";
import type { EditorialLabel } from "@nextpress/shared/editorial-label";

export type ReferenceTargets = {
  mediaIds: ReadonlySet<string>;
  taxonomyIds: ReadonlySet<string>;
  pageIds: ReadonlySet<string>;
  userIds: ReadonlySet<string>;
};

type ReferenceEdges = {
  media: {
    revisionId: string;
    mediaId: string;
    usage: string;
    path: string;
    position: number;
  }[];
  taxonomies: {
    revisionId: string;
    taxonomyId: string;
    usage: string;
    position: number;
  }[];
  pages: {
    revisionId: string;
    targetPageId: string;
    usage: string;
    path: string;
  }[];
};

/** Produces the references a private revision keeps. Missing targets hold the plan; they are never silently detached. */
export function mapEditorialReferenceEdges(
  revisionId: string,
  snapshot: {
    fields: Pick<
      EditorialSnapshot["fields"],
      "parentId" | "listingTaxonomyId" | "pageDocument"
    > &
      Partial<Pick<EditorialSnapshot["fields"], "content" | "excerpt">>;
    relationships: EditorialSnapshot["relationships"];
  },
  targets?: ReferenceTargets,
) {
  const collector = createEdgeCollector(revisionId, targets);
  const { fields, relationships } = snapshot;
  const listingIds = new Set<string>();

  addRelationshipEdges(collector, relationships);

  if (fields.listingTaxonomyId) {
    listingIds.add(fields.listingTaxonomyId);
  }

  if (fields.parentId) {
    collector.addPage(fields.parentId);
  }

  fields.pageDocument?.blocks.forEach((block, index) =>
    collectBlockReferences(
      collector,
      block,
      `pageDocument.blocks.${index}`,
      listingIds,
    ),
  );

  addRichContentReferences(collector, fields);

  [...listingIds].forEach((id, position) =>
    collector.addTaxonomy(id, "LISTING", position),
  );

  return { edges: collector.edges, issues: collector.issues };
}

type EdgeCollector = ReturnType<typeof createEdgeCollector>;

/** Missing targets are recorded as issues; a plan with issues is held rather than written. */
function createEdgeCollector(revisionId: string, targets?: ReferenceTargets) {
  const edges: ReferenceEdges = { media: [], taxonomies: [], pages: [] };
  const issues: string[] = [];

  return {
    edges,
    issues,
    addMedia(mediaId: string, usage: string, path: string, position: number) {
      if (targets && !targets.mediaIds.has(mediaId)) {
        issues.push(`MISSING_MEDIA:${path}`);

        return;
      }

      edges.media.push({ revisionId, mediaId, usage, path, position });
    },
    addTaxonomy(taxonomyId: string, usage: string, position: number) {
      if (targets && !targets.taxonomyIds.has(taxonomyId)) {
        issues.push(`MISSING_TAXONOMY:${usage}:${position}`);

        return;
      }

      edges.taxonomies.push({ revisionId, taxonomyId, usage, position });
    },
    addPage(targetPageId: string) {
      if (!targets || targets.pageIds.has(targetPageId)) {
        edges.pages.push({
          revisionId,
          targetPageId,
          usage: "PARENT",
          path: "parentId",
        });
      } else {
        issues.push("MISSING_PAGE:parentId");
      }
    },
  };
}

function addRelationshipEdges(
  collector: EdgeCollector,
  relationships: EditorialSnapshot["relationships"],
) {
  if (relationships.coverId) {
    collector.addMedia(relationships.coverId, "COVER", "coverId", 0);
  }

  relationships.gallery.forEach((item, position) => {
    collector.addMedia(
      item.mediaId,
      "GALLERY",
      `gallery.${position}`,
      position,
    );
  });
  relationships.tagIds.forEach((id, position) =>
    collector.addTaxonomy(id, "TAG", position),
  );
  relationships.categoryIds.forEach((id, position) =>
    collector.addTaxonomy(id, "CATEGORY", position),
  );
}

/** Rich-text fields reference images and documents through their serialized content. */
function addRichContentReferences(
  collector: EdgeCollector,
  fields: Partial<Pick<EditorialSnapshot["fields"], "content" | "excerpt">>,
) {
  for (const [field, value] of [
    ["content", fields.content],
    ["excerpt", fields.excerpt],
  ] as const) {
    richContentMediaIds(value ?? null).forEach((mediaId, position) =>
      collector.addMedia(
        mediaId,
        "CONTENT",
        `${field}.image.${position}`,
        position,
      ),
    );
    richContentDocumentIds(value ?? null).forEach((mediaId, position) =>
      collector.addMedia(
        mediaId,
        "CONTENT",
        `${field}.document.${position}`,
        position,
      ),
    );
  }
}

type PageBlock = NonNullable<
  EditorialSnapshot["fields"]["pageDocument"]
>["blocks"][number];

type RichTextBlock = Extract<PageBlock, { type: "rich-text" }>;

function collectRichTextReferences(
  collector: EdgeCollector,
  block: RichTextBlock,
  path: string,
) {
  richContentMediaIds(block.props.document).forEach((id, position) =>
    collector.addMedia(
      id,
      "DOCUMENT",
      `${path}.props.document.image.${position}`,
      position,
    ),
  );
  richContentDocumentIds(block.props.document).forEach((id, position) =>
    collector.addMedia(
      id,
      "DOCUMENT",
      `${path}.props.document.link.${position}.documentId`,
      position,
    ),
  );
}

function collectBlockReferences(
  collector: EdgeCollector,
  block: PageBlock,
  path: string,
  listingIds: Set<string>,
) {
  if (block.type === "columns") {
    block.regions.forEach((region, regionIndex) =>
      region.forEach((child, childIndex) =>
        collectBlockReferences(
          collector,
          child,
          `${path}.regions.${regionIndex}.${childIndex}`,
          listingIds,
        ),
      ),
    );
  } else if (
    (block.type === "image" || block.type === "hero") &&
    block.props.mediaId
  ) {
    collector.addMedia(
      block.props.mediaId,
      "DOCUMENT",
      `${path}.props.mediaId`,
      0,
    );
  } else if (block.type === "document") {
    collector.addMedia(
      block.props.documentId,
      "DOCUMENT",
      `${path}.props.documentId`,
      0,
    );
  } else if (block.type === "rich-text") {
    collectRichTextReferences(collector, block, path);
  } else if (block.type === "content-listing" && block.props.taxonomyId) {
    listingIds.add(block.props.taxonomyId);
  }
}

type PageSource = {
  id: string;
  title: string;
  homepageComposition: unknown;
  slug: string;
  excerpt: string | null;
  editorialLabel: EditorialLabel | null;
  content: string;
  pageDocument: string | null;
  layout: string;
  inHeaderMenu: boolean;
  inFooterMenu: boolean;
  parentId: string | null;
  listingKind: string | null;
  listingTaxonomyId: string | null;
  eventStart: Date | null;
  eventEnd: Date | null;
  eventLocation: string | null;
  registrationUrl: string | null;
  redirectTo: string | null;
  coverId: string | null;
  status: string;
  publishedAt: Date | null;
  authorId: string | null;
  workingVersion: number;
  updatedAt: Date;
  createdAt: Date;
  taxonomies: { taxonomyId: string; taxonomy: { type: string } }[];
  gallery: { mediaId: string; sort: number }[];
};

/** Current Page state is a baseline snapshot, never represented as historical editorial activity. */
export function pageSnapshotMapping(page: PageSource) {
  const snapshot = {
    schemaVersion: 1 as const,
    fields: snapshotFields(page),
    relationships: snapshotRelationships(page),
    extensions: { schemaVersion: 1 as const, values: {} },
  };

  return {
    snapshot,
    hash: createHash("sha256").update(JSON.stringify(snapshot)).digest("hex"),
    published: page.status === "PUBLISHED" && page.publishedAt !== null,
  };
}

// The composition is stored as JSON. A value that no longer parses is read as absent, as the public site reads it.
function storedHomepageComposition(value: unknown) {
  const parsed = HomepageSettingsSchema.nullable().safeParse(value);

  return parsed.success ? parsed.data : null;
}

function snapshotFields(page: PageSource) {
  return {
    title: page.title,
    slug: page.slug,
    excerpt: page.excerpt,
    editorialLabel: page.editorialLabel,
    content: page.content,
    pageDocument: page.pageDocument ? JSON.parse(page.pageDocument) : null,
    layout: page.layout,
    homepageComposition: storedHomepageComposition(page.homepageComposition),
    inHeaderMenu: page.inHeaderMenu,
    inFooterMenu: page.inFooterMenu,
    parentId: page.parentId,
    listingKind: page.listingKind,
    listingTaxonomyId: page.listingTaxonomyId,
    eventStart: page.eventStart?.toISOString() ?? null,
    eventEnd: page.eventEnd?.toISOString() ?? null,
    eventLocation: page.eventLocation,
    registrationUrl: page.registrationUrl,
    redirectTo: page.redirectTo,
  };
}

function snapshotRelationships(page: PageSource) {
  return {
    coverId: page.coverId,
    tagIds: page.taxonomies
      .filter((item) => item.taxonomy.type === "TAG")
      .map((item) => item.taxonomyId)
      .sort(),
    categoryIds: page.taxonomies
      .filter((item) => item.taxonomy.type === "CATEGORY")
      .map((item) => item.taxonomyId)
      .sort(),
    gallery: page.gallery
      .map(({ mediaId, sort }) => ({ mediaId, sort }))
      .sort((a, b) => a.sort - b.sort || a.mediaId.localeCompare(b.mediaId)),
  };
}
