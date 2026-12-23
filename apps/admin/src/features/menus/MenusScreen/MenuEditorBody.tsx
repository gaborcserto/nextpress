import { ConfirmDialog } from "@/ui/primitives";

import { MenuLocationPanel } from "./MenuLocationPanel";
import { MenuLocationTabs } from "./MenuLocationTabs";

import type { MenuTranslate } from "./menu-types";
import type { useMenuDestinations } from "./use-menu-destinations";
import type { useMenuEditor } from "./use-menu-editor";
import type { MenuFeedback } from "./use-menu-feedback";

type MenuEditorBodyProps = {
  editor: ReturnType<typeof useMenuEditor>;
  feedback: MenuFeedback;
  destinations: ReturnType<typeof useMenuDestinations>;
  busy: boolean;
  search: string;
  onSearchChange: (search: string) => void;
  sidebarSupported: boolean;
  translate: MenuTranslate;
};

// The disabled-while-saving location panels and the discard guard. The dialog sits
// outside the fieldset so its buttons stay usable when the form is disabled.
export function MenuEditorBody({
  editor,
  feedback,
  destinations,
  busy,
  search,
  onSearchChange,
  sidebarSupported,
  translate,
}: MenuEditorBodyProps) {
  return (
    <>
      <fieldset disabled={busy} className="admin-tab-stack">
        <MenuLocationTabs
          sidebarSupported={sidebarSupported}
          activeLocation={editor.activeLocation}
          onSelect={editor.selectLocation}
          translate={translate}
        >
          <MenuLocationPanel
            draft={editor.draft}
            setDraft={editor.setDraft}
            busy={busy}
            feedback={feedback}
            destinations={destinations}
            search={search}
            onSearchChange={onSearchChange}
            translate={translate}
          />
        </MenuLocationTabs>
      </fieldset>
      <ConfirmDialog
        open={editor.requestedLocation !== null}
        title={translate("menus.discardChanges")}
        onCancelAction={editor.dismissLocation}
        onConfirmAction={editor.confirmLocation}
      />
    </>
  );
}
