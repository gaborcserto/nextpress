"use client";

import RevisionEditor from "@/features/content/RevisionEditor/RevisionEditor";

import { HomepageGate } from "./HomepageGate";

/** The Homepage's revision history, opened from the dedicated Homepage editor. */
export function HomepageRevisionsScreen() {
  return <HomepageGate>{(id) => <RevisionEditor pageId={id} />}</HomepageGate>;
}
