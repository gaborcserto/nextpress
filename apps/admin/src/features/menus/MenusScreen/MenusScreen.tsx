"use client";

import { useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";

import { MenuEditorForm } from "./MenuEditorForm";
import { useMenuDestinations } from "./use-menu-destinations";
import { useMenuEditor } from "./use-menu-editor";
import { useMenuFeedback } from "./use-menu-feedback";
import { useSidebarSupport } from "./use-sidebar-support";

// Navigation menu editor: one menu per location, a flat draft edited as a tree, and
// destination pickers that follow the search box.
export function MenusScreen() {
  const translate = useTranslations();
  const [search, setSearch] = useState("");
  const feedback = useMenuFeedback();
  const editor = useMenuEditor(feedback);
  const destinations = useMenuDestinations(search, translate);
  const sidebarSupported = useSidebarSupport();

  if (editor.loading) {
    return <p role="status">{translate("menus.loading")}</p>;
  }

  return (
    <MenuEditorForm
      editor={editor}
      feedback={feedback}
      destinations={destinations}
      search={search}
      onSearchChange={setSearch}
      sidebarSupported={sidebarSupported}
      translate={translate}
    />
  );
}
