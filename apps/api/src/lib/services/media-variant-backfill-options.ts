import { MediaIdSchema } from "@nextpress/shared/media";
import { z } from "zod";

const targetNameSchema = z.string().regex(/^nextpress_[a-z0-9_]+$/);
const clusterIdSchema = z.string().regex(/^\d+$/);
const positiveIntegerSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number);
const batchSizeSchema = positiveIntegerSchema.pipe(z.number().max(100));
const maxItemsSchema = positiveIntegerSchema.pipe(z.number().max(250));

const cursorSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/)
  .transform((value, context) => {
    const cursor = Buffer.from(value, "base64url").toString("utf8");

    if (
      Buffer.from(cursor, "utf8").toString("base64url") !== value ||
      !MediaIdSchema.safeParse(cursor).success
    ) {
      context.addIssue({
        code: "custom",
        message: "Invalid continuation cursor",
      });

      return z.NEVER;
    }

    return cursor;
  });

const optionSchema = z.discriminatedUnion("name", [
  z.object({ name: z.literal("target-database"), value: targetNameSchema }),
  z.object({ name: z.literal("target-cluster"), value: clusterIdSchema }),
  z.object({ name: z.literal("batch-size"), value: batchSizeSchema }),
  z.object({ name: z.literal("max-items"), value: maxItemsSchema }),
  z.object({ name: z.literal("cursor"), value: cursorSchema }),
]);

export type MediaVariantBackfillOptions = {
  targetDatabase: string;
  targetCluster: string;
  batchSize?: number;
  maxItems?: number;
  cursor?: string;
};

export function parseMediaVariantBackfillArgs(
  args: readonly string[],
): MediaVariantBackfillOptions {
  const parsed = args.map(parseOptionArgument);
  const names = parsed.map(({ name }) => name);

  if (
    new Set(names).size !== names.length ||
    !names.includes("target-database") ||
    !names.includes("target-cluster")
  ) {
    throw confirmationRequired();
  }

  const targetDatabase = parsed.find(({ name }) => name === "target-database");
  const targetCluster = parsed.find(({ name }) => name === "target-cluster");

  if (
    targetDatabase?.name !== "target-database" ||
    targetCluster?.name !== "target-cluster"
  ) {
    throw confirmationRequired();
  }

  const options: MediaVariantBackfillOptions = {
    targetDatabase: targetDatabase.value,
    targetCluster: targetCluster.value,
  };
  const batchSize = parsed.find(({ name }) => name === "batch-size");
  const maxItems = parsed.find(({ name }) => name === "max-items");
  const cursor = parsed.find(({ name }) => name === "cursor");

  if (batchSize?.name === "batch-size") {
    options.batchSize = batchSize.value;
  }

  if (maxItems?.name === "max-items") {
    options.maxItems = maxItems.value;
  }

  if (cursor?.name === "cursor") {
    options.cursor = cursor.value;
  }

  return options;
}

function parseOptionArgument(argument: string) {
  const match = /^--([a-z-]+)=(.+)$/.exec(argument);

  if (!match) {
    throw new TypeError("Invalid media backfill argument");
  }

  const option = optionSchema.safeParse({
    name: match[1],
    value: match[2],
  });

  if (!option.success) {
    throw new TypeError("Invalid media backfill option");
  }

  return option.data;
}

function confirmationRequired() {
  return new TypeError("Explicit database and cluster confirmation required");
}

export function encodeMediaVariantBackfillCursor(cursor: string | null) {
  return cursor ? Buffer.from(cursor, "utf8").toString("base64url") : null;
}
