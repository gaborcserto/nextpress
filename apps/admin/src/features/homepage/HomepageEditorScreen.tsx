"use client";

import PageEditorScreen from "@/features/pages/PageEditorScreen";

import { HomepageGate } from "./HomepageGate";

/** The dedicated Homepage editor: the Homepage page opened on its own route. */
export function HomepageEditorScreen() {
  return (
    <HomepageGate>
      {(id) => <PageEditorScreen id={id} homepageEditor />}
    </HomepageGate>
  );
}
