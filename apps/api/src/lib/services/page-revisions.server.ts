import { homepageCompositionJson } from "./homepage-composition.server";

import type {
  Prisma,
  PageRevision,
} from "@nextpress/db/generated/prisma/client";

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
      canonicalJson(fields.homepageComposition)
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

export function revisionFieldsOf(page: {
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  layout: PageRevisionFields["layout"];
  editorialLabel: PageRevisionFields["editorialLabel"];
  homepageComposition: Prisma.JsonValue | null;
  pageDocument: string | null;
}): PageRevisionFields {
  return {
    title: page.title,
    slug: page.slug,
    excerpt: page.excerpt,
    content: page.content,
    layout: page.layout,
    editorialLabel: page.editorialLabel,
    homepageComposition: page.homepageComposition,
    pageDocument: page.pageDocument,
  };
}
