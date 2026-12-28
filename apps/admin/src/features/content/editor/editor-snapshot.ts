/**
 * Serializes editor values into a comparable string. Equal content serializes equally even when
 * object key order, empty formatting marks or adjacent identical text runs differ.
 */
export function editorSnapshot<
  T extends { tags?: unknown; categories?: unknown },
>(values: T, persistedTags: boolean, cache: WeakMap<object, string>): string {
  const { tags, categories, ...fields } = values;

  return stableValue(
    persistedTags ? fields : { ...fields, tags, categories },
    cache,
  );
}

/** Cache immutable subtrees so typing a title does not serialize the document again. */
function stableValue(value: unknown, cache: WeakMap<object, string>): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }

  const previous = cache.get(value);

  if (previous !== undefined) {
    return previous;
  }

  const result = Array.isArray(value)
    ? stableArray(value, cache)
    : stableObject(value, cache);

  cache.set(value, result);

  return result;
}

function stableArray(value: unknown[], cache: WeakMap<object, string>): string {
  const nodes: unknown[] = [];

  for (const item of value) {
    const last = nodes[nodes.length - 1];

    if (
      isTextNode(item) &&
      isTextNode(last) &&
      sameFormatting(item, last, cache)
    ) {
      nodes[nodes.length - 1] = { ...last, text: last.text + item.text };
    } else {
      nodes.push(item);
    }
  }

  return `[${nodes.map((item) => stableValue(item, cache)).join(",")}]`;
}

function isTextNode(value: unknown): value is { text: string } & object {
  return (
    !!value &&
    typeof value === "object" &&
    "text" in value &&
    typeof value.text === "string"
  );
}

/** Adjacent text nodes with the same formatting are one run, so splitting text does not change the snapshot. */
function sameFormatting(
  first: object,
  second: object,
  cache: WeakMap<object, string>,
): boolean {
  return (
    stableValue({ ...first, text: "" }, cache) ===
    stableValue({ ...second, text: "" }, cache)
  );
}

function stableObject(value: object, cache: WeakMap<object, string>): string {
  return `{${Object.entries(value)
    .filter(([key, field]) => keepField(key, field, value))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, field]) => {
      const date =
        typeof field === "string" &&
        ["publishedAt", "eventStart", "eventEnd"].includes(key)
          ? new Date(field)
          : null;
      const normalized =
        date && !Number.isNaN(date.getTime()) ? date.toISOString() : field;

      return `${JSON.stringify(key)}:${stableValue(normalized, cache)}`;
    })
    .join(",")}}`;
}

/** Defaults that the editor omits (empty values, unset marks, a level on non-headings) do not count as changes. */
function keepField(key: string, field: unknown, owner: object): boolean {
  return (
    field !== undefined &&
    field !== null &&
    !(
      field === false &&
      ["bold", "italic", "underline", "strikethrough", "code"].includes(key)
    ) &&
    !(key === "align" && field === "left") &&
    !(key === "level" && "type" in owner && owner.type !== "heading")
  );
}
