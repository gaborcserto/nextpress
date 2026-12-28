import { MediaBrowseSchema } from "@nextpress/shared/media";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  contentTestUrl,
  createContentTestIdentity,
  openContentTestDatabase,
  verifyContentTestDatabase,
  removeContentTestRows,
  type ContentTestDatabase,
} from "../testing/content-transaction-fixtures";

const identity = createContentTestIdentity();
const { slug, actor } = identity;
let db: ContentTestDatabase;
let update: typeof import("./page-aggregate").updatePageWithTaxonomies;

describe.skipIf(!contentTestUrl)(
  "isolated content transactions: media references",
  () => {
    beforeAll(async () => {
      db = await openContentTestDatabase(identity);
      update = (await import("./page-aggregate")).updatePageWithTaxonomies;
    });
    afterAll(async () => {
      if (!db) {
        return;
      }

      await verifyContentTestDatabase(db);
      await removeContentTestRows(db, identity);
    });

    it("serializes gallery assignment against asset deletion", async () => {
      const { deleteMedia, MediaReferencedError } =
        await import("@/lib/services/media.server");
      const { MediaSelectionError } = await import("./page-media-references");

      const asset = await db.media.create({
        data: {
          id: `${slug}-race-asset`,
          url: `/media/${slug}-race-asset`,
          mime: "image/png",
        },
      });

      const page = await db.page.create({
        data: {
          type: "PAGE",
          layout: "GALLERY",
          title: "Gallery race",
          slug: `${slug}-gallery-race`,
          content: "",
        },
      });

      const [assignment, deletion] = await Promise.allSettled([
        update(
          { id: page.id, type: "PAGE", actor },
          { expectedVersion: 0, galleryIds: [asset.id] },
        ),
        deleteMedia(asset.id, actor),
      ]);

      const references = await db.pageMedia.findMany({
        where: { pageId: page.id },
      });

      const retained = await db.media.findUnique({ where: { id: asset.id } });

      if (assignment.status === "fulfilled") {
        expect(deletion).toMatchObject({
          status: "rejected",
          reason: expect.any(MediaReferencedError),
        });
        expect(references).toMatchObject([{ mediaId: asset.id, sort: 0 }]);
        expect(retained).not.toBeNull();
      } else {
        expect(assignment.reason).toBeInstanceOf(MediaSelectionError);
        expect(deletion.status).toBe("fulfilled");
        expect(references).toEqual([]);
        expect(retained).toBeNull();
      }
    });

    it("serves public originals and thumbnails only while an exact rich image reference is published", async () => {
      const { GET: original } =
        await import("@/app/api/public/media/[id]/route");
      const { GET: variant } =
        await import("@/app/api/public/media/[id]/variants/[variant]/route");
      const { mediaStorage } =
        await import("@/lib/services/media-storage.server");
      const id = `${slug}-public-rich`;
      const key = `${randomUUID()}.png`;
      const bytes = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==",
        "base64",
      );

      const root = await mkdtemp(
        path.join(tmpdir(), "nextpress-media-public-"),
      );
      vi.stubEnv("MEDIA_STORAGE_ROOT", root);

      try {
        await mediaStorage.put(key, bytes);
        await db.media.create({
          data: {
            id,
            key,
            url: `/media/${id}`,
            mime: "image/png",
            width: 1,
            height: 1,
            size: bytes.length,
          },
        });
        const page = await db.page.create({
          data: {
            type: "POST",
            slug: id,
            title: "Public rich image",
            content: `Reference guide for ${id}`,
            status: "PUBLISHED",
            publishedAt: new Date("2025-01-01"),
          },
        });
        const url = `http://localhost/api/public/media/${id}`;

        const readOriginal = () =>
          original(new Request(url), { params: Promise.resolve({ id }) });

        const readThumbnail = () =>
          variant(new Request(`${url}/variants/thumbnail`), {
            params: Promise.resolve({ id, variant: "thumbnail" }),
          });

        expect((await readOriginal()).status).toBe(404);
        expect((await readThumbnail()).status).toBe(404);
        const content = JSON.stringify([
          { type: "image", mediaId: id, alt: "", children: [{ text: "" }] },
        ]);

        await db.page.update({ where: { id: page.id }, data: { content } });

        const responses = await Promise.all([readOriginal(), readThumbnail()]);

        for (const response of responses) {
          expect(response.status).toBe(200);
          expect(response.headers.get("cache-control")).toBe(
            "private, no-store",
          );
          expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
        }

        await db.page.update({
          where: { id: page.id },
          data: { status: "DRAFT" },
        });

        expect((await readOriginal()).status).toBe(404);
        expect((await readThumbnail()).status).toBe(404);
      } finally {
        vi.unstubAllEnvs();
        await rm(root, { recursive: true, force: true });
      }
    });

    it.each(["content", "excerpt", "history"] as const)(
      "protects a rich image referenced only in %s until the source is removed",
      async (source) => {
        const { deleteMedia, MediaReferencedError } =
          await import("@/lib/services/media.server");
        const { mediaStorage } =
          await import("@/lib/services/media-storage.server");
        const key = `${randomUUID()}.png`;
        const id = `${slug}-rich-${source}`;
        const root = await mkdtemp(
          path.join(tmpdir(), "nextpress-media-reference-"),
        );
        vi.stubEnv("MEDIA_STORAGE_ROOT", root);

        try {
          const rich = JSON.stringify([
            { type: "image", mediaId: id, alt: "", children: [{ text: "" }] },
          ]);
          const bytes = Buffer.from([1, 2, 3]);
          await mediaStorage.put(key, bytes);
          await db.media.create({
            data: { id, key, url: `/media/${id}`, mime: "image/png" },
          });
          const page = await db.page.create({
            data: {
              type: "PAGE",
              slug: id,
              title: "Rich image retention",
              content: source === "content" ? rich : "",
              excerpt: source === "excerpt" ? rich : null,
            },
          });

          if (source === "history") {
            await db.pageRevision.create({
              data: {
                pageId: page.id,
                title: page.title,
                slug: page.slug,
                content: rich,
                layout: "STANDARD",
                status: "DRAFT",
              },
            });
          }

          await expect(deleteMedia(id, actor)).rejects.toBeInstanceOf(
            MediaReferencedError,
          );
          await expect(
            db.media.findUnique({ where: { id } }),
          ).resolves.not.toBeNull();
          await expect(mediaStorage.read(key)).resolves.toEqual(bytes);

          await db.page.delete({ where: { id: page.id } });
          await deleteMedia(id, actor);

          await expect(
            db.media.findUnique({ where: { id } }),
          ).resolves.toBeNull();
          await expect(mediaStorage.read(key)).rejects.toMatchObject({
            code: "ENOENT",
          });
        } finally {
          vi.unstubAllEnvs();
          await rm(root, { recursive: true, force: true });
        }
      },
    );

    it.each(["save", "delete"] as const)(
      "serializes rich-text assignment and deletion when %s acquires the lock first",
      async (first) => {
        const { deleteMedia, MediaReferencedError } =
          await import("@/lib/services/media.server");
        const { MediaSelectionError } = await import("./page-media-references");
        const id = `${slug}-rich-race-${first}`;
        const page = await db.page.create({
          data: {
            type: "POST",
            slug: id,
            title: "Rich image race",
            content: "",
          },
        });
        await db.media.create({
          data: { id, url: `/media/${id}`, mime: "image/png" },
        });
        const content = JSON.stringify([
          { type: "image", mediaId: id, alt: "", children: [{ text: "" }] },
        ]);

        let signalLockHeld = () => {};

        let releaseLock = () => {};
        const lockHeld = new Promise<void>((resolve) => {
          signalLockHeld = resolve;
        });
        const lockReleased = new Promise<void>((resolve) => {
          releaseLock = resolve;
        });
        const holder = db.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(71520261111::bigint)`;
          signalLockHeld();
          await lockReleased;
        });
        const actions = {
          save: () =>
            update(
              { id: page.id, type: "POST", actor },
              { expectedVersion: 0, content },
            ),
          delete: () => deleteMedia(id, actor),
        };

        const waiters = async () => {
          const [row] = await db.$queryRaw<{ count: number }[]>`
          SELECT count(*)::int AS count FROM pg_locks
          WHERE locktype = 'advisory' AND NOT granted
            AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
            AND classid::bigint = (71520261111::bigint >> 32)
            AND objid::bigint = (71520261111::bigint & 4294967295)
        `;

          return row?.count ?? 0;
        };

        try {
          await Promise.race([lockHeld, holder]);
          const winner = Promise.allSettled([actions[first]()]);
          const second = first === "save" ? "delete" : "save";
          let loser: typeof winner | undefined;

          try {
            await expect.poll(waiters).toBe(1);
            loser = Promise.allSettled([actions[second]()]);
            await expect.poll(waiters).toBe(2);
          } finally {
            releaseLock();
            await Promise.all([holder, winner, loser]);
          }

          expect(await winner).toMatchObject([{ status: "fulfilled" }]);
          expect(await loser).toMatchObject([
            {
              status: "rejected",
              reason: expect.any(
                first === "save" ? MediaReferencedError : MediaSelectionError,
              ),
            },
          ]);
          const stored = await db.page.findUniqueOrThrow({
            where: { id: page.id },
          });

          const asset = await db.media.findUnique({ where: { id } });

          expect(stored.content).toBe(first === "save" ? content : "");
          expect(asset !== null).toBe(first === "save");
        } finally {
          releaseLock();
          await holder;
          await db.page.delete({ where: { id: page.id } });
          await db.media.deleteMany({ where: { id } });
        }
      },
    );

    it("scopes media browsing and metadata writes to the owning author with stable pagination", async () => {
      const { browseMedia, editMedia } =
        await import("@/lib/services/media-library.server");

      const owner = await db.user.create({
        data: { name: "Media test owner" },
      });
      const author = { id: owner.id, role: "AUTHOR" as const };
      const created = new Date("2025-01-01T00:00:00Z");
      const assets = Array.from({ length: 25 }, (_, index) => {
        const number = String(index).padStart(2, "0");

        return {
          id: `${slug}-browse-${number}`,
          url: `/media/${slug}-browse-${number}`,
          filename: `Árvíz ${number}.jpg`,
          mime: "image/png",
          originalMime: "image/jpeg",
          uploadedById: owner.id,
          createdAt: created,
        };
      });
      const hidden = { ...assets[0], id: `${slug}-hidden`, uploadedById: null };
      await db.media.createMany({ data: [...assets, hidden] });

      try {
        const filters = {
          q: "Árvíz",
          mime: "image/jpeg",
          sort: "createdAt",
          direction: "desc",
        };
        const first = await browseMedia(
          MediaBrowseSchema.parse(filters),
          author,
        );

        const last = await browseMedia(
          MediaBrowseSchema.parse({ ...filters, page: 2 }),
          author,
        );
        expect(first.items.map(({ id }) => id)).toEqual(
          assets.slice(0, 24).map(({ id }) => id),
        );
        expect(first.hasMore).toBe(true);
        expect(last).toMatchObject({
          items: [{ id: assets[24].id }],
          hasMore: false,
        });

        const metadata = {
          title: "Media title",
          alt: "",
          caption: "Őszi kép",
          description: "Kísérleti leírás",
        };
        await expect(editMedia(hidden.id, metadata, author)).rejects.toThrow();
        await editMedia(assets[0].id, metadata, author);
        const matches = await browseMedia(
          MediaBrowseSchema.parse({ q: "Őszi" }),
          author,
        );
        expect(matches.items).toMatchObject([
          { ...metadata, id: assets[0].id },
        ]);
      } finally {
        await db.media.deleteMany({
          where: { id: { in: [...assets, hidden].map(({ id }) => id) } },
        });
        await db.user.delete({ where: { id: owner.id } });
      }
    });
  },
);
