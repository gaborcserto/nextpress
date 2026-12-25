import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { disposableDatabaseName } from "@/lib/testing/disposable-database";
import { verifyDisposableDatabase } from "@/lib/testing/docker-database";

vi.mock("server-only", () => ({}));

// Reads only. A query that names a column missing from the database fails here, not in production.
const databaseUrl = process.env.NEXTPRESS_CONTENT_TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)(
  "public settings against the migrated schema",
  () => {
    let prisma!: typeof import("@nextpress/db/src/client").prisma;

    beforeAll(async () => {
      if (!databaseUrl) {
        throw new Error("Missing isolated content integration database URL");
      }

      const candidate = (await import("@nextpress/db/src/client")).prisma;
      await verifyDisposableDatabase(
        disposableDatabaseName(
          databaseUrl,
          process.env.DATABASE_URL,
          "content",
        ),
        candidate,
      );
      prisma = candidate;
    });

    afterAll(async () => {
      await prisma?.$disconnect();
    });

    it("reads the public settings, including the discovery block, from the migrated SiteSettings table", async () => {
      const { getPublicSiteSettings } = await import("./settings.server");

      const settings = await getPublicSiteSettings();

      expect(settings.discovery).toEqual({
        searchEngineIndexing: expect.any(Boolean),
        rssFeed: expect.any(Boolean),
        rssFooterLink: expect.any(Boolean),
      });
    });

    it("reads the stored discovery preferences through the migrated discoverySettings column", async () => {
      const { readStoredDiscoverySettings } =
        await import("../settings/discovery-settings.server");

      expect(await readStoredDiscoverySettings()).toEqual(
        expect.objectContaining({
          searchEngineIndexing: expect.any(Boolean),
          rssPostLimit: expect.any(Number),
        }),
      );
    });
  },
);
