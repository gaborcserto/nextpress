import "server-only";

import { ImageVariantIdSchema, MediaIdSchema } from "@nextpress/shared/media";
import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, open, opendir, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

function storageRoot() {
  // Runtime media is mutable private data, never a deployment-tracing input.
  const root = path.resolve(
    /* turbopackIgnore: true */ process.env.MEDIA_STORAGE_ROOT?.trim() ||
      ".media",
  );

  if (root.split(path.sep).some((part) => part.toLowerCase() === "public")) {
    throw new Error("Media storage must be outside public directories");
  }

  return root;
}

function storagePath(key: string) {
  if (!/^[a-f0-9-]{36}\.(?:png|jpg|webp|avif|gif|pdf)$/.test(key)) {
    throw new Error("Invalid storage key");
  }

  return path.join(/* turbopackIgnore: true */ storageRoot(), key);
}

export function validateMediaStorageConfiguration() {
  storageRoot();
}

function isMissingFile(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

export const mediaStorage = {
  async put(key: string, bytes: Uint8Array) {
    const destination = storagePath(key);
    await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
    const file = await open(destination, "wx", 0o600);

    try {
      try {
        await file.writeFile(bytes);
      } finally {
        await file.close();
      }
    } catch (error) {
      try {
        await unlink(destination);
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          "Incomplete media write",
        );
      }

      throw error;
    }
  },

  read(key: string) {
    return readFile(/* turbopackIgnore: true */ storagePath(key));
  },

  async readBounded(key: string, maximum: number) {
    const file = await open(/* turbopackIgnore: true */ storagePath(key), "r");

    try {
      const info = await file.stat();

      if (!info.isFile() || info.size > maximum || info.size < 1) {
        return null;
      }

      const bytes = Buffer.alloc(info.size + 1);
      let offset = 0;

      while (offset < bytes.length) {
        const { bytesRead } = await file.read(
          bytes,
          offset,
          bytes.length - offset,
          offset,
        );

        if (!bytesRead) {
          break;
        }

        offset += bytesRead;
      }

      return offset === info.size ? bytes.subarray(0, offset) : null;
    } finally {
      await file.close();
    }
  },

  async stream(key: string) {
    const file = await open(/* turbopackIgnore: true */ storagePath(key), "r");

    // Node and lib.dom declare different types for the same WHATWG stream.
    return Readable.toWeb(
      file.createReadStream(),
    ) as ReadableStream<Uint8Array>;
  },

  remove(key: string) {
    return unlink(storagePath(key));
  },
};

const derivativeKeyPattern =
  /^[a-f0-9]{64}-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.webp$/;

function derivativePath(key: string) {
  if (!derivativeKeyPattern.test(key)) {
    throw new Error("Invalid derivative storage key");
  }

  return path.join(
    /* turbopackIgnore: true */ storageRoot(),
    "derivatives",
    key,
  );
}

export function createDerivativeKey(
  mediaId: string,
  sourceKey: string,
  variant: string,
  version: number,
) {
  if (
    !MediaIdSchema.safeParse(mediaId).success ||
    !ImageVariantIdSchema.safeParse(variant).success ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    !/^[a-f0-9-]{36}\.(?:png|jpg|webp|avif|gif)$/.test(sourceKey)
  ) {
    throw new Error("Invalid derivative identity");
  }

  const identity = createHash("sha256")
    .update(JSON.stringify([mediaId, sourceKey, variant, version]))
    .digest("hex");

  return `${identity}-${randomUUID()}.webp`;
}

export const derivativeStorage = {
  openDirectory() {
    return opendir(path.join(storageRoot(), "derivatives"), { bufferSize: 32 });
  },

  async readBounded(key: string, maximum: number) {
    const file = await open(derivativePath(key), "r");

    try {
      const info = await file.stat();

      if (!info.isFile() || info.size > maximum || info.size < 1) {
        return null;
      }

      const bytes = Buffer.alloc(info.size + 1);
      let offset = 0;

      while (offset < bytes.length) {
        const { bytesRead } = await file.read(
          bytes,
          offset,
          bytes.length - offset,
          offset,
        );

        if (!bytesRead) {
          break;
        }

        offset += bytesRead;
      }

      return offset === info.size ? bytes.subarray(0, offset) : null;
    } finally {
      await file.close();
    }
  },

  async put(key: string, bytes: Uint8Array) {
    const destination = derivativePath(key);
    const directory = path.dirname(destination);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    // The temporary name is derived from the registered output key so recovery
    // can associate both files with the same durable attempt record.
    const temporary = path.join(directory, `.${key}.tmp`);
    const file = await open(temporary, "wx", 0o600);

    try {
      try {
        await file.writeFile(bytes);
      } finally {
        await file.close();
      }

      // A hard link publishes complete bytes without replacing an existing key.
      await link(temporary, destination);
    } catch (error) {
      try {
        await unlink(temporary);
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          "Incomplete derivative write",
        );
      }

      throw error;
    }

    await unlink(temporary);
  },

  read(key: string) {
    return readFile(/* turbopackIgnore: true */ derivativePath(key));
  },

  async exists(key: string) {
    try {
      const file = await open(derivativePath(key), "r");
      await file.close();

      return true;
    } catch (error) {
      if (isMissingFile(error)) {
        return false;
      }

      throw error;
    }
  },

  async remove(key: string) {
    try {
      await unlink(derivativePath(key));
    } catch (error) {
      if (!isMissingFile(error)) {
        throw error;
      }
    }
  },

  async removeTemporary(key: string) {
    const destination = derivativePath(key);

    try {
      await unlink(path.join(path.dirname(destination), `.${key}.tmp`));
    } catch (error) {
      if (!isMissingFile(error)) {
        throw error;
      }
    }
  },
};
