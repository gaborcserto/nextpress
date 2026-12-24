import { pageLayouts } from "@nextpress/shared/content";

/** Only the Homepage is a system page; its identity is fixed. */
export function isSystemPage(layout: string | undefined) {
  return layout === pageLayouts.home;
}
