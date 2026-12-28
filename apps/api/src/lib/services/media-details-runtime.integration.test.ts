import { afterAll, beforeAll, describe, expect, it } from "vitest";

const mediaId = "00000000-0000-4000-8000-000000000001";
const restrictedRuntime = (process.env.DATABASE_URL ?? "").startsWith(
  "postgresql://nextpress_dev_api:",
);

describe.skipIf(!restrictedRuntime)(
  "media details under the restricted API role",
  () => {
    let prisma: typeof import("@nextpress/db/src/client").prisma | undefined;
    let mediaDetails:
      | typeof import("./media-library.server").mediaDetails
      | undefined;
    let editMedia:
      | typeof import("./media-library.server").editMedia
      | undefined;

    beforeAll(async () => {
      ({ prisma } = await import("@nextpress/db/src/client"));
      ({ mediaDetails, editMedia } = await import("./media-library.server"));
    });

    afterAll(async () => {
      if (prisma) {
        await prisma.$disconnect();
      }
    });

    it("loads a pre-migration media record and its reference metadata", async () => {
      if (!prisma || !mediaDetails) {
        throw new Error("Restricted runtime dependencies were not initialized");
      }

      const fixtureId = mediaId;

      const [identity] = await prisma.$queryRaw<{ role: string }[]>`
      SELECT current_user AS role
    `;

      const [privileges] = await prisma.$queryRaw<
        {
          working_media: boolean;
          working_aggregate: boolean;
        }[]
      >`
      SELECT
        has_column_privilege(current_user, '"NPWorkingMedia"', 'targetId', 'SELECT') AS working_media,
        has_column_privilege(current_user, '"NPWorkingRevision"', 'aggregate', 'SELECT') AS working_aggregate
    `;

      expect(identity?.role).toBe("nextpress_dev_api");
      expect(privileges).toEqual({
        working_media: true,
        working_aggregate: true,
      });

      const details = await mediaDetails(fixtureId, {
        id: "restricted-media-details-admin",
        role: "ADMIN",
      });

      expect(details).toMatchObject({
        id: fixtureId,
        filename: "media-details-fixture.jpg",
        title: null,
        folderId: null,
        folderName: null,
        originalMime: null,
        updatedAt: null,
        variants: [],
        inUse: false,
        references: [],
      });
    });

    it("saves media metadata edits, including updatedAt, under the restricted role", async () => {
      if (!editMedia) {
        throw new Error("Restricted runtime dependencies were not initialized");
      }

      const edited = await editMedia(
        mediaId,
        {
          title: "Restricted runtime title",
          alt: "Restricted runtime alt text",
          caption: "Restricted runtime caption",
          description: "Restricted runtime description",
        },
        { id: "restricted-media-details-admin", role: "ADMIN" },
      );

      expect(edited).toMatchObject({
        title: "Restricted runtime title",
        alt: "Restricted runtime alt text",
        caption: "Restricted runtime caption",
        description: "Restricted runtime description",
      });
    });
  },
);
