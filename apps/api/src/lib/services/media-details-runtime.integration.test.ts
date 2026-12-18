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

    beforeAll(async () => {
      ({ prisma } = await import("@nextpress/db/src/client"));
      ({ mediaDetails } = await import("./media-library.server"));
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
          revision_media: boolean;
          working_media: boolean;
          content_aggregate: boolean;
          working_aggregate: boolean;
        }[]
      >`
      SELECT
        has_column_privilege(current_user, '"ContentRevisionMedia"', 'mediaId', 'SELECT') AS revision_media,
        has_column_privilege(current_user, '"NPWorkingMedia"', 'targetId', 'SELECT') AS working_media,
        has_column_privilege(current_user, '"ContentRevision"', 'aggregate', 'SELECT') AS content_aggregate,
        has_column_privilege(current_user, '"NPWorkingRevision"', 'aggregate', 'SELECT') AS working_aggregate
    `;

      expect(identity?.role).toBe("nextpress_dev_api");
      expect(privileges).toEqual({
        revision_media: true,
        working_media: true,
        content_aggregate: true,
        working_aggregate: true,
      });

      const details = await mediaDetails(fixtureId, {
        id: "restricted-media-details-admin",
        role: "ADMIN",
      });

      expect(details).toMatchObject({
        id: fixtureId,
        filename: "legacy-media-details.jpg",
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
  },
);
