/** Joins the class names that are set, for conditional class lists. */
export function cx(...classes: Array<string | false | undefined>) {
  return classes.filter(Boolean).join(" ");
}
