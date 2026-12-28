import "server-only";

import {
  pageLayouts,
  readingMinutesFromContent,
} from "@nextpress/shared/content";

import { PublicationFieldsSchema } from "@/lib/validation/page";

import {
  homepageCompositionJson,
  publicHomepageComposition,
} from "./homepage-composition.server";
import { currentTaxonomies, recordPageRevision } from "./page-revisions.server";
import { captureWorkingAggregate } from "./working-aggregate";

import type { Prisma } from "@nextpress/db/generated/prisma/client";
import type { HomepageSettings } from "@nextpress/shared/homepage-settings";
import type { HomepagePublicationNotice } from "@nextpress/shared/revisions";

import type { WorkingAggregate } from "@/lib/validation/working-aggregate";

import type { LockedSource } from "./working-aggregate-locks.server";

type PublicationOperation = "PUBLISH" | "UNPUBLISH" | "EXECUTE";

type PublicationInput = {
  operation: PublicationOperation;
  actorId: string;
  source: LockedSource;
  currentAggregate: WorkingAggregate;
  aggregate: WorkingAggregate;
};

/**
 * Write the public page for a publication command and return the aggregate the
 * page now holds. Unpublishing and executing a release keep the draft content
 * the author saved, so only the publication state and tags move with the page.
 */
export async function publishSourceAggregate(
  tx: Prisma.TransactionClient,
  input: PublicationInput,
): Promise<{
  acceptedSourceVersion: number;
  aggregate: WorkingAggregate;
  homepagePublication: HomepagePublicationNotice | null;
}> {
  const { source, operation } = input;
  const unpublish = operation === "UNPUBLISH";

  if (!unpublish) {
    // Validate the actual projection after capture, restore or pinned selection.
    PublicationFieldsSchema.parse(input.aggregate.snapshot.fields);
  }

  const { homepageComposition, homepagePublication } =
    await publishedHomepageComposition(tx, input);

  const updated = await tx.page.update({
    where: { id: source.id },
    data: publishedPageData(input, homepageComposition),
  });

  if (!unpublish) {
    await replaceTaxonomyLinks(
      tx,
      source.id,
      input.aggregate.snapshot.relationships,
    );
  }

  await recordPageRevision(tx, {
    pageId: source.id,
    actorId: input.actorId,
    fields: {
      title: updated.title,
      slug: updated.slug,
      excerpt: updated.excerpt,
      content: updated.content,
      layout: updated.layout,
      editorialLabel: updated.editorialLabel,
      homepageComposition: updated.homepageComposition,
      pageDocument: updated.pageDocument,
      taxonomies: await currentTaxonomies(tx, source.id),
    },
    status: updated.status,
    publishedAt: updated.publishedAt,
    workingVersion: updated.workingVersion,
    note: operation,
  });

  return { ...(await finalizePublication(tx, input)), homepagePublication };
}

/** Only fields editable/restorable by this contract are assigned; specialized fields, categories, gallery and counters stay intact. */
function publishedPageData(
  input: PublicationInput,
  homepageComposition: HomepageSettings | null,
): Prisma.PageUncheckedUpdateInput {
  const { source, aggregate } = input;
  const fields = aggregate.snapshot.fields;
  const unpublish = input.operation === "UNPUBLISH";
  let publishedAt = source.publishedAt;

  if (
    !unpublish &&
    (source.status !== "PUBLISHED" || !publishedAt || publishedAt > new Date())
  ) {
    publishedAt = new Date();
  }

  return {
    ...(unpublish
      ? {}
      : {
          title: fields.title,
          slug: fields.slug,
          content: fields.content,
          readingMinutes: readingMinutesFromContent(fields.content),
          excerpt: fields.excerpt,
          editorialLabel: fields.editorialLabel,
          homepageComposition: homepageCompositionJson(homepageComposition),
          layout: fields.layout,
          ...(fields.layout === pageLayouts.posts
            ? { listingTaxonomyId: fields.listingTaxonomyId }
            : {}),
          pageDocument: aggregate.rawPageDocument,
          inHeaderMenu: fields.inHeaderMenu,
          inFooterMenu: fields.inFooterMenu,
        }),
    status: unpublish ? "DRAFT" : "PUBLISHED",
    publishedAt,
    workingVersion: { increment: 1 },
  };
}

/**
 * A published Homepage keeps only references that are still public. The draft keeps its own
 * selection, so the editor still shows what was dropped.
 */
async function publishedHomepageComposition(
  tx: Prisma.TransactionClient,
  input: PublicationInput,
): Promise<{
  homepageComposition: HomepageSettings | null;
  homepagePublication: HomepagePublicationNotice | null;
}> {
  const { fields } = input.aggregate.snapshot;

  if (
    input.operation === "UNPUBLISH" ||
    fields.layout !== pageLayouts.home ||
    !fields.homepageComposition
  ) {
    return {
      homepageComposition: fields.homepageComposition,
      homepagePublication: null,
    };
  }

  const { composition, homepagePublication } = await publicHomepageComposition(
    tx,
    fields.homepageComposition,
    new Date(),
  );

  return { homepageComposition: composition, homepagePublication };
}

/** The snapshot holds every tag and category of the story, so publication replaces both link types. */
async function replaceTaxonomyLinks(
  tx: Prisma.TransactionClient,
  pageId: string,
  relationships: { tagIds: string[]; categoryIds: string[] },
) {
  await tx.pageOnTaxonomy.deleteMany({
    where: { pageId, taxonomy: { type: { in: ["TAG", "CATEGORY"] } } },
  });
  await tx.pageOnTaxonomy.createMany({
    data: [...relationships.tagIds, ...relationships.categoryIds].map(
      (taxonomyId) => ({
        pageId,
        taxonomyId,
      }),
    ),
  });
}

/** Read back the page as stored, then pin the fence version it now carries. */
async function finalizePublication(
  tx: Prisma.TransactionClient,
  input: PublicationInput,
): Promise<{ acceptedSourceVersion: number; aggregate: WorkingAggregate }> {
  const { source, operation } = input;
  const finalSource = await tx.page.findUniqueOrThrow({
    where: { id: source.id },
    include: {
      taxonomies: { include: { taxonomy: true } },
      gallery: true,
    },
  });

  const fence = await tx.nPContentFence.findUniqueOrThrow({
    where: { pageId: source.id },
  });

  const baseline = captureWorkingAggregate(finalSource);
  let release = input.aggregate.release;

  if (release?.state === "PENDING") {
    release = {
      ...release,
      state: operation === "EXECUTE" ? "EXECUTED" : "CANCELLED",
    };
  }

  const keepsDraftContent =
    operation === "UNPUBLISH" || operation === "EXECUTE";

  return {
    acceptedSourceVersion: fence.version,
    aggregate: {
      ...baseline,
      ...(keepsDraftContent
        ? {
            snapshot: input.currentAggregate.snapshot,
            rawPageDocument: input.currentAggregate.rawPageDocument,
          }
        : {}),
      ...(release ? { release } : {}),
    },
  };
}
