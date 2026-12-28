import { Prisma } from "@nextpress/db/generated/prisma/client";
import { z } from "zod";

import { setTaxonomyLinks } from "@/lib/repos/tagRepo";

import { homepageCompositionJson } from "./homepage-composition.server";

import type { PageRevision } from "@nextpress/db/generated/prisma/client";

/** Tag and category IDs of one revision. A revision whose record is NULL predates taxonomy history. */
export const RevisionTaxonomiesSchema = z.strictObject({
  tagIds: z.array(z.string().min(1).max(191)).max(100),
  categoryIds: z.array(z.string().min(1).max(191)).max(100),
});

export type RevisionTaxonomies = z.infer<typeof RevisionTaxonomiesSchema>;

/** Recorded assignments and the page's current ones are compared and written in this sorted form. */
function sortedTaxonomies(value: RevisionTaxonomies): RevisionTaxonomies {
  return {
    tagIds: [...new Set(value.tagIds)].sort(),
    categoryIds: [...new Set(value.categoryIds)].sort(),
  };
}

/**
 * The assignments a revision recorded, or null when it recorded none. Null keeps the current assignments on
 * restore; an explicit empty list clears them.
 */
export function recordedTaxonomies(
  value: Prisma.JsonValue | null | undefined,
): RevisionTaxonomies | null {
  const parsed = RevisionTaxonomiesSchema.safeParse(value ?? null);

  return parsed.success ? sortedTaxonomies(parsed.data) : null;
}

function taxonomiesJson(
  value: RevisionTaxonomies | null,
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return value === null ? Prisma.DbNull : sortedTaxonomies(value);
}

/** The content a revision keeps. It mirrors the legacy `PageRevision` columns, which all histories share. */
export type PageRevisionFields = {
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  layout: PageRevision["layout"];
  editorialLabel: PageRevision["editorialLabel"];
  /** The Home page composition in full, including section switches, selections and order. */
  homepageComposition: Prisma.JsonValue | null;
  /** Serialized page document, as stored on the page. */
  pageDocument: string | null;
  /** Tag and category assignments, or null when they are not known for this revision. */
  taxonomies: RevisionTaxonomies | null;
};

export type RecordPageRevisionInput = {
  pageId: string;
  actorId: string | null;
  fields: PageRevisionFields;
  status: PageRevision["status"];
  publishedAt: Date | null;
  workingVersion: number;
  note: string | null;
  /** Restores always add a revision, even when the restored content equals the latest one. */
  force?: boolean;
};

/**
 * Appends one revision to the page's history inside the caller's transaction, so the revision and
 * the content change commit or roll back together. An unchanged save adds nothing: the latest
 * revision already has the same content, status and publication time. Returns null in that case.
 */
export async function recordPageRevision(
  tx: Prisma.TransactionClient,
  input: RecordPageRevisionInput,
): Promise<PageRevision | null> {
  const latest = await tx.pageRevision.findFirst({
    where: { pageId: input.pageId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  if (!input.force && latest && sameRevision(latest, input)) {
    return null;
  }

  return createPageRevision(tx, input);
}

/** Adds a revision unconditionally. Restores use it: a restore is a new step even when content matches. */
export function createPageRevision(
  tx: Prisma.TransactionClient,
  input: RecordPageRevisionInput,
): Promise<PageRevision> {
  return tx.pageRevision.create({
    data: {
      pageId: input.pageId,
      authorId: input.actorId,
      title: input.fields.title,
      slug: input.fields.slug,
      excerpt: input.fields.excerpt,
      content: input.fields.content,
      layout: input.fields.layout,
      editorialLabel: input.fields.editorialLabel,
      homepageComposition: homepageCompositionJson(
        input.fields.homepageComposition,
      ),
      pageDocument: input.fields.pageDocument,
      taxonomies: taxonomiesJson(input.fields.taxonomies),
      workingVersion: input.workingVersion,
      status: input.status,
      publishedAt: input.publishedAt,
      note: input.note,
    },
  });
}

function sameRevision(
  latest: PageRevision,
  input: RecordPageRevisionInput,
): boolean {
  const { fields } = input;

  return (
    latest.title === fields.title &&
    latest.slug === fields.slug &&
    latest.excerpt === fields.excerpt &&
    latest.content === fields.content &&
    latest.layout === fields.layout &&
    latest.editorialLabel === fields.editorialLabel &&
    latest.pageDocument === fields.pageDocument &&
    latest.status === input.status &&
    (latest.publishedAt?.getTime() ?? null) ===
      (input.publishedAt?.getTime() ?? null) &&
    canonicalJson(latest.homepageComposition) ===
      canonicalJson(fields.homepageComposition) &&
    canonicalJson(recordedTaxonomies(latest.taxonomies)) ===
      canonicalJson(
        fields.taxonomies === null
          ? null
          : recordedTaxonomies(fields.taxonomies),
      )
  );
}

/** Stable serialization, so equal compositions compare equal whatever their key order. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }

  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`,
      )
      .join(",")}}`;
  }

  return JSON.stringify(value ?? null);
}

export function revisionFieldsOf(
  page: {
    title: string;
    slug: string;
    excerpt: string | null;
    content: string;
    layout: PageRevisionFields["layout"];
    editorialLabel: PageRevisionFields["editorialLabel"];
    homepageComposition: Prisma.JsonValue | null;
    pageDocument: string | null;
  },
  taxonomies: RevisionTaxonomies,
): PageRevisionFields {
  return {
    title: page.title,
    slug: page.slug,
    excerpt: page.excerpt,
    content: page.content,
    layout: page.layout,
    editorialLabel: page.editorialLabel,
    homepageComposition: page.homepageComposition,
    pageDocument: page.pageDocument,
    taxonomies,
  };
}

/** The tag and category IDs a page holds, read inside the caller's transaction. */
export async function currentTaxonomies(
  tx: Prisma.TransactionClient,
  pageId: string,
): Promise<RevisionTaxonomies> {
  const links = await tx.pageOnTaxonomy.findMany({
    where: { pageId },
    select: { taxonomy: { select: { id: true, type: true } } },
  });

  return sortedTaxonomies({
    tagIds: links
      .filter(({ taxonomy }) => taxonomy.type === "TAG")
      .map(({ taxonomy }) => taxonomy.id),
    categoryIds: links
      .filter(({ taxonomy }) => taxonomy.type === "CATEGORY")
      .map(({ taxonomy }) => taxonomy.id),
  });
}

/**
 * The assignments a write commits: each supplied list, and the page's current list for a type the write
 * leaves out. Call it before the write, so the revision records what the page will hold afterwards.
 */
export async function resolvedTaxonomies(
  tx: Prisma.TransactionClient,
  pageId: string,
  supplied: { tagIds?: string[]; categoryIds?: string[] },
): Promise<RevisionTaxonomies> {
  if (supplied.tagIds !== undefined && supplied.categoryIds !== undefined) {
    return sortedTaxonomies({
      tagIds: supplied.tagIds,
      categoryIds: supplied.categoryIds,
    });
  }

  const current = await currentTaxonomies(tx, pageId);

  return sortedTaxonomies({
    tagIds: supplied.tagIds ?? current.tagIds,
    categoryIds: supplied.categoryIds ?? current.categoryIds,
  });
}

/**
 * Keeps only the recorded IDs that still name an existing taxonomy of the same type. A deleted taxonomy is
 * dropped from the restore and never recreated.
 */
export async function availableTaxonomies(
  tx: Prisma.TransactionClient,
  recorded: RevisionTaxonomies,
): Promise<RevisionTaxonomies> {
  const ids = [...recorded.tagIds, ...recorded.categoryIds];
  const found = ids.length
    ? await tx.taxonomy.findMany({
        where: { id: { in: ids } },
        select: { id: true, type: true },
      })
    : [];
  const typeOf = new Map(found.map(({ id, type }) => [id, type]));

  return {
    tagIds: recorded.tagIds.filter((id) => typeOf.get(id) === "TAG"),
    categoryIds: recorded.categoryIds.filter(
      (id) => typeOf.get(id) === "CATEGORY",
    ),
  };
}

/**
 * Applies a revision's recorded assignments to its page inside the caller's transaction. A revision without
 * a record leaves the page's assignments as they are.
 */
export async function restoreRecordedTaxonomies(
  tx: Prisma.TransactionClient,
  pageId: string,
  recorded: RevisionTaxonomies | null,
) {
  if (recorded === null) {
    return;
  }

  const available = await availableTaxonomies(tx, recorded);

  await setTaxonomyLinks(pageId, "TAG", available.tagIds, tx);
  await setTaxonomyLinks(pageId, "CATEGORY", available.categoryIds, tx);
}
