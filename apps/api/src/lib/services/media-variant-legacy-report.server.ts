import "server-only";

import { prisma } from "@nextpress/db/src/client";

import { derivativeStorage } from "./media-storage.server";

// The caller supplies directory entries from an independently bounded inventory.
// Unknown names are reported, never opened or removed.
export async function reportLegacyDerivativeCandidates(
  names: readonly string[],
) {
  if (names.length > 200) {
    throw new RangeError("Too many derivative candidates");
  }

  const items: {
    name: string;
    status: "registered" | "referenced" | "legacy" | "database_error";
  }[] = [];

  for (const name of names) {
    if (!name || name === "." || name === ".." || /[\\/\0]/.test(name)) {
      throw new Error("Invalid derivative directory entry");
    }

    const key =
      name.startsWith(".") && name.endsWith(".tmp") ? name.slice(1, -4) : name;

    try {
      const [attempt, reference] = await Promise.all([
        prisma.mediaVariantAttemptFile.findUnique({
          where: { key },
          select: { key: true },
        }),
        prisma.mediaVariant.findUnique({
          where: { key },
          select: { key: true },
        }),
      ]);

      items.push({
        name,
        status: reference ? "referenced" : attempt ? "registered" : "legacy",
      });
    } catch {
      items.push({ name, status: "database_error" });
    }
  }

  return items;
}

// The directory handle is the continuation for one bounded, nonrecursive pass.
export async function* scanLegacyDerivativeCandidates(batchSize = 50) {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 200) {
    throw new RangeError("Invalid reconciliation batch size");
  }

  let directory: Awaited<ReturnType<typeof derivativeStorage.openDirectory>>;

  try {
    directory = await derivativeStorage.openDirectory();
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return;
    }

    throw error;
  }

  let names: string[] = [];

  for await (const entry of directory) {
    names.push(entry.name);

    if (names.length === batchSize) {
      yield await reportLegacyDerivativeCandidates(names);
      names = [];
    }
  }

  if (names.length) {
    yield await reportLegacyDerivativeCandidates(names);
  }
}
