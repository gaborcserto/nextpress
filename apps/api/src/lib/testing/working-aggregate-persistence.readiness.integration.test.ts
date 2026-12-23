import { describe, expect, it, vi } from "vitest";

import {
  db,
  url,
  useWorkingAggregateDatabase,
} from "./working-aggregate-fixtures";

describe.skipIf(!url)("Private draft rehearsal admission", () => {
  useWorkingAggregateDatabase();

  it("refuses rehearsal under the schema-create-capable harness role", async () => {
    const { requirePrivateDraftAdmission, PrivateDraftUnavailableError } =
      await import("../services/private-draft-admission.server");

    const [privileges] = await db.$queryRaw<
      { canCreateInPublicSchema: boolean }[]
    >`
      SELECT has_schema_privilege('public', 'CREATE') AS "canCreateInPublicSchema"`;
    expect(privileges?.canCreateInPublicSchema).toBe(true);
    vi.stubEnv("NEXTPRESS_PRIVATE_DRAFT_REHEARSAL", "enabled");

    try {
      await expect(requirePrivateDraftAdmission(db)).rejects.toBeInstanceOf(
        PrivateDraftUnavailableError,
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
