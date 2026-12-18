import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const action = process.argv[2];
const prefix = process.argv[3];

if (
  !["seed", "cleanup"].includes(action ?? "") ||
  !prefix ||
  !/^media-acceptance-[\da-f-]{36}$/.test(prefix)
) {
  throw new Error("Invalid media library fixture request");
}

const mediaRoot = path.resolve(
  process.env.MEDIA_STORAGE_ROOT ?? ".notes/e2e-media",
);
const image = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWP4z8AARwjWfwYGAG+qB/l/O6VpAAAAAElFTkSuQmCC",
  "base64",
);
const assets: { id: string; filename: string }[] = [];

async function seedMediaFixtures() {
  const { prisma } = await import("@nextpress/db/src/client");

  try {
    if (action === "cleanup") {
      const fixtures = await prisma.media.findMany({
        where: { filename: { startsWith: `${prefix}-` } },
        select: { id: true, key: true },
      });

      await prisma.media.deleteMany({
        where: { id: { in: fixtures.map(({ id }) => id) } },
      });

      for (const { key } of fixtures) {
        if (key && /^[a-f0-9-]{36}\.png$/.test(key)) {
          await unlink(path.resolve(mediaRoot, key)).catch((error: unknown) => {
            if (
              !(
                error instanceof Error &&
                "code" in error &&
                error.code === "ENOENT"
              )
            ) {
              throw error;
            }
          });
        }
      }

      return;
    }

    await mkdir(mediaRoot, { recursive: true });

    for (let index = 0; index < 26; index++) {
      const filename = `${prefix}-${String(index).padStart(2, "0")}.png`;
      const asset = await prisma.media.create({
        data: {
          url: "/media/pending",
          mime: "image/png",
          width: 4,
          height: 2,
          alt: filename,
          filename,
          originalMime: "image/png",
          size: image.byteLength,
        },
      });
      assets.push({ id: asset.id, filename });
      const key = `${randomUUID()}.png`;

      await writeFile(path.resolve(mediaRoot, key), image);
      await prisma.media.update({
        where: { id: asset.id },
        data: { url: `/media/${asset.id}`, key },
      });
    }

    process.stdout.write(JSON.stringify(assets));
  } catch (error) {
    const fixtures = await prisma.media.findMany({
      where: { filename: { startsWith: `${prefix}-` } },
      select: { id: true, key: true },
    });

    await prisma.media.deleteMany({
      where: { id: { in: fixtures.map(({ id }) => id) } },
    });

    for (const { key } of fixtures) {
      if (key && /^[a-f0-9-]{36}\.png$/.test(key)) {
        await unlink(path.resolve(mediaRoot, key)).catch(() => undefined);
      }
    }

    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

void seedMediaFixtures().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
