import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";

import { MenuAlerts } from "./MenuAlerts";
import { MenuEditorBody } from "./MenuEditorBody";
import { MenuPageActions } from "./MenuPageActions";
import { useMenuSave } from "./use-menu-save";

import type { MenuTranslate } from "./menu-types";
import type { useMenuDestinations } from "./use-menu-destinations";
import type { useMenuEditor } from "./use-menu-editor";
import type { MenuFeedback } from "./use-menu-feedback";

type MenuEditorFormProps = {
  editor: ReturnType<typeof useMenuEditor>;
  feedback: MenuFeedback;
  destinations: ReturnType<typeof useMenuDestinations>;
  search: string;
  onSearchChange: (search: string) => void;
  sidebarSupported: boolean;
  translate: MenuTranslate;
};

// The loaded menu editor: page chrome, save and discard, and the editable body.
export function MenuEditorForm({
  editor,
  feedback,
  destinations,
  search,
  onSearchChange,
  sidebarSupported,
  translate,
}: MenuEditorFormProps) {
  const { draft, saved, dirty } = editor;
  const save = useMenuSave({
    saved,
    draft,
    setMenus: editor.setMenus,
    selectMenu: editor.selectMenu,
    translate,
    feedback,
  });
  const busy = save.pending !== null;

  return (
    <AdminPageLayout
      title={translate("general.navigation.menus")}
      description={translate("menus.manageYourWebsiteNavigation")}
      status={
        dirty ? (
          <span role="status">{translate("menus.unsavedChanges")}</span>
        ) : null
      }
      actions={
        <MenuPageActions
          dirty={dirty}
          busy={busy}
          saving={save.pending === "save"}
          onCancel={editor.cancelChanges}
          onSave={() => void save.persist()}
          translate={translate}
        />
      }
    >
      <MenuAlerts
        feedback={feedback}
        destinationError={destinations.destinationError}
        translate={translate}
      />
      <MenuEditorBody
        editor={editor}
        feedback={feedback}
        destinations={destinations}
        busy={busy}
        search={search}
        onSearchChange={onSearchChange}
        sidebarSupported={sidebarSupported}
        translate={translate}
      />
    </AdminPageLayout>
  );
}
