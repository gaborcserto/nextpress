import { PublicPaginationSchema } from "@nextpress/shared/api-contracts";

/**
 * Strict query validation for public taxonomy directories: duplicate, unknown and non-decimal
 * parameters are rejected before the bounded schema applies defaults. Returns null when invalid.
 */
export function parseStrictPublicPagination(params: URLSearchParams) {
  const malformed = [...params.keys()].some(
    (key) =>
      !["limit", "offset"].includes(key) ||
      params.getAll(key).length > 1 ||
      !/^\d+$/.test(params.get(key) ?? ""),
  );

  if (malformed) {
    return null;
  }

  const parsed = PublicPaginationSchema.safeParse(Object.fromEntries(params));

  return parsed.success ? parsed.data : null;
}
