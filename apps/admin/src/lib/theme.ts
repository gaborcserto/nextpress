/** With no preference cookie, CSS follows the operating system. */
export function normalizeThemeCookie(
  value: unknown,
): "light" | "dark" | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === "light" || value === "dark") {
    return value;
  }

  return "light";
}
