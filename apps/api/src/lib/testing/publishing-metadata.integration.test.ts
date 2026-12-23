import { serializeRichContent } from "@nextpress/shared/content";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  command,
  db,
  prefix,
  seed,
  saveDisposableWorkingAggregate,
  url,
  useWorkingAggregateDatabase,
} from "./working-aggregate-fixtures";

// Patch content is a serialized rich-content document, as the editor saves it.
const documentWithWords = (count: number) =>
  serializeRichContent([
    {
      type: "paragraph",
      children: [
        { text: Array.from({ length: count }, () => "word").join(" ") },
      ],
    },
  ]);
const longBody = documentWithWords(500);
const shortBody = documentWithWords(10);

describe.skipIf(!url)(
  "publishing persists reading time, labels and homepage selections",
  () => {
    useWorkingAggregateDatabase();

    it("stores reading time and the label through the editor's publish, and serves them publicly", async () => {
      const publisher = { id: randomUUID(), role: "ADMIN" as const };
      await db.user.create({ data: { id: publisher.id, roleId: "b04-admin" } });
      const source = await seed("POST");
      const slug = `${prefix}-metadata-${randomUUID()}`;
      const { findPublishedPostSummaries } =
        await import("@/lib/public/public-listings.server");
      const { getPublishedPost } = await import("@/lib/public/content.server");

      // Draft the story with a long body and the Live label, then publish the saved draft.
      const draft = await command(source.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...draft,
          edit: {
            ...draft.edit,
            patch: {
              title: "Labelled",
              slug,
              content: longBody,
              editorialLabel: "LIVE",
            },
          },
        },
        publisher,
      );
      const publish = await command(source.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...publish,
          operation: "PUBLISH",
          edit: { ...publish.edit, patch: {} },
        },
        publisher,
      );

      const stored = await db.page.findUniqueOrThrow({
        where: { id: source.id },
        select: { status: true, readingMinutes: true, editorialLabel: true },
      });
      expect(stored).toEqual({
        status: "PUBLISHED",
        readingMinutes: 3,
        editorialLabel: "LIVE",
      });

      const [summary] = await findPublishedPostSummaries({
        ids: [source.id],
        take: 1,
      });
      expect(summary?.summary).toMatchObject({
        readingMinutes: 3,
        editorialLabel: "LIVE",
      });
      const article = await getPublishedPost(slug);
      expect(article).toMatchObject({ editorialLabel: "LIVE" });

      // A later publish with a shorter body recalculates reading time and clears the label.
      const edit = await command(source.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...edit,
          edit: {
            ...edit.edit,
            patch: { content: shortBody, editorialLabel: null },
          },
        },
        publisher,
      );
      const republish = await command(source.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...republish,
          operation: "PUBLISH",
          edit: { ...republish.edit, patch: {} },
        },
        publisher,
      );

      expect(
        await db.page.findUniqueOrThrow({
          where: { id: source.id },
          select: { readingMinutes: true, editorialLabel: true },
        }),
      ).toEqual({ readingMinutes: 1, editorialLabel: null });
    });

    it("keeps homepage composition on the Home page and serves only its published state", async () => {
      const publisher = { id: randomUUID(), role: "ADMIN" as const };
      await db.user.create({ data: { id: publisher.id, roleId: "b04-admin" } });
      const source = await seed("POST");
      const { DEFAULT_HOMEPAGE_SETTINGS } =
        await import("@nextpress/shared/homepage-settings");
      const { homepageCompositionReferencesMissing } =
        await import("@/lib/services/homepage-composition.server");
      const { getPublishedHomepage } =
        await import("@/lib/public/homepage.server");

      const composition = {
        ...DEFAULT_HOMEPAGE_SETTINGS,
        featured: {
          enabled: true,
          layout: "lead" as const,
          mode: "manual" as const,
          postIds: [source.id],
        },
      };

      // A missing story is refused before it can be stored with the Home page.
      await expect(
        homepageCompositionReferencesMissing(db, {
          ...composition,
          featured: {
            enabled: true,
            layout: "lead" as const,
            mode: "manual" as const,
            postIds: [randomUUID()],
          },
        }),
      ).resolves.toBe(true);
      await expect(
        homepageCompositionReferencesMissing(db, composition),
      ).resolves.toBe(false);

      // The composition lives on a published Home page; drafts and unpublished pages are not public.
      const home = await db.page.create({
        data: {
          type: "PAGE",
          slug: `${prefix}-home-${randomUUID()}`,
          title: "Home",
          content: "",
          status: "PUBLISHED",
          publishedAt: new Date("2020-01-01T00:00:00Z"),
          layout: "HOME",
          homepageComposition: composition,
        },
      });
      expect(
        (await getPublishedHomepage()).featured.map(({ slug }) => slug),
      ).toEqual([source.slug]);

      // Unpublishing the story removes it from the public homepage without changing the Home page.
      await db.page.update({
        where: { id: source.id },
        data: { status: "DRAFT" },
      });
      expect((await getPublishedHomepage()).featured).toEqual([]);

      await db.page.update({
        where: { id: home.id },
        data: { status: "DRAFT" },
      });
      await db.page.delete({ where: { id: home.id } });
    });

    it("previews an unsaved composition through the public visibility rules", async () => {
      const source = await seed("POST");
      const { DEFAULT_HOMEPAGE_SETTINGS } =
        await import("@nextpress/shared/homepage-settings");
      const { resolveDraftHomepage } =
        await import("@/lib/public/homepage.server");

      const hidden = await db.page.create({
        data: {
          type: "POST",
          slug: `${prefix}-draft-${randomUUID()}`,
          title: "Unpublished draft",
          content: "",
          status: "DRAFT",
        },
      });

      // The editor may pick an unpublished story; the preview must not show it.
      const draft = {
        ...DEFAULT_HOMEPAGE_SETTINGS,
        featured: {
          enabled: true,
          layout: "lead" as const,
          mode: "manual" as const,
          postIds: [hidden.id, source.id],
        },
      };
      const preview = await resolveDraftHomepage(draft, "magazine");

      expect(preview.featured.map(({ slug }) => slug)).toEqual([source.slug]);

      await db.page.delete({ where: { id: hidden.id } });
    });

    it("serves only published standard and gallery pages as carousel slides, in the chosen order", async () => {
      const source = await seed("POST");
      const { DEFAULT_HOMEPAGE_SETTINGS } =
        await import("@nextpress/shared/homepage-settings");
      const { resolveDraftHomepage } =
        await import("@/lib/public/homepage.server");

      const page = (
        layout: "STANDARD" | "GALLERY",
        status: "PUBLISHED" | "DRAFT",
      ) =>
        db.page.create({
          data: {
            type: "PAGE",
            layout,
            slug: `${prefix}-slide-${randomUUID()}`,
            title: `${layout} ${status}`,
            content: "",
            status,
            publishedAt:
              status === "PUBLISHED" ? new Date("2020-01-01T00:00:00Z") : null,
          },
        });
      const [unpublished, standard, gallery] = await Promise.all([
        page("STANDARD", "DRAFT"),
        page("STANDARD", "PUBLISHED"),
        page("GALLERY", "PUBLISHED"),
      ]);

      // The draft page is never a slide; the posts and pages keep the chosen order.
      const preview = await resolveDraftHomepage(
        {
          ...DEFAULT_HOMEPAGE_SETTINGS,
          carousel: {
            ...DEFAULT_HOMEPAGE_SETTINGS.carousel,
            mode: "manual" as const,
            contentIds: [unpublished.id, standard.id, gallery.id, source.id],
          },
        },
        "magazine",
      );

      expect(
        preview.carousel.map((slide) =>
          slide.kind === "PAGE"
            ? { kind: slide.kind, layout: slide.layout, slug: slide.slug }
            : { kind: slide.kind, layout: null, slug: slide.slug },
        ),
      ).toEqual([
        { kind: "PAGE", layout: "STANDARD", slug: standard.slug },
        { kind: "PAGE", layout: "GALLERY", slug: gallery.slug },
        { kind: "POST", layout: null, slug: source.slug },
      ]);

      await db.page.deleteMany({
        where: { id: { in: [unpublished.id, standard.id, gallery.id] } },
      });
    });

    it("adds one history entry per changing draft save, attributed to the saving user, and none for an unchanged save", async () => {
      const author = { id: randomUUID(), role: "ADMIN" as const };
      await db.user.create({ data: { id: author.id, roleId: "b04-admin" } });
      const source = await seed("POST");

      const before = await db.pageRevision.count({
        where: { pageId: source.id },
      });

      const changed = await command(source.id);
      await saveDisposableWorkingAggregate(
        db,
        { ...changed, edit: { ...changed.edit, patch: { title: "Revised" } } },
        author,
      );
      const history = await db.pageRevision.findMany({
        where: { pageId: source.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });

      expect(history).toHaveLength(before + 1);
      expect(history[0]).toMatchObject({
        title: "Revised",
        status: "DRAFT",
        authorId: author.id,
      });

      // The same content again is an unchanged save: the working draft advances, the history does not.
      const unchanged = await command(source.id);
      await saveDisposableWorkingAggregate(
        db,
        {
          ...unchanged,
          edit: { ...unchanged.edit, patch: { title: "Revised" } },
        },
        author,
      );
      expect(
        await db.pageRevision.count({ where: { pageId: source.id } }),
      ).toBe(before + 1);
    });
  },
);
