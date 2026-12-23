import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives";
import { AdminFormDialog } from "@/ui/primitives/AdminDialogHeader/AdminFormDialog";
import { ConfirmDialog } from "@/ui/primitives/ConfirmDialog";

import { FolderDestination } from "./FolderDestination";
import { type FolderDialogAction } from "./media-browser-model";
import { type FolderDialog } from "./use-folder-dialog";

/** The create, rename and move dialog and the delete confirmation for folders. */
export function MediaFolderDialogs({ folders }: { folders: FolderDialog }) {
  return (
    <>
      <FolderFormDialog folders={folders} />
      <FolderDeleteConfirm folders={folders} />
    </>
  );
}

function folderDialogTitle(
  action: FolderDialogAction | undefined,
  text: (
    key: "newFolder" | "renameFolder" | "moveSelected" | "moveFolder",
  ) => string,
) {
  switch (action) {
    case "create":
      return text("newFolder");
    case "rename":
      return text("renameFolder");
    case "moveAssets":
      return text("moveSelected");
    default:
      return text("moveFolder");
  }
}

function FolderFormDialog({ folders }: { folders: FolderDialog }) {
  const text = useTranslations("media");
  const { folderDialog } = folders;
  const action = folderDialog?.action;

  return (
    <AdminFormDialog
      open={folderDialog !== null}
      title={folderDialogTitle(action, text)}
      pending={folders.folderPending}
      onClose={folders.closeDialog}
    >
      <form className="mt-4 grid gap-4" onSubmit={folders.saveFolder}>
        {(action === "create" || action === "rename") && (
          <FolderNameField folders={folders} />
        )}
        {folderDialog &&
          (action === "create" ||
            action === "move" ||
            action === "moveAssets") && (
            <FolderDestinationField folders={folders} dialog={folderDialog} />
          )}
        {folders.folderError && (
          <p role="alert">
            {action === "moveAssets"
              ? text("moveError")
              : text("folderOperationError")}
          </p>
        )}
        <FolderFormActions folders={folders} />
      </form>
    </AdminFormDialog>
  );
}

function FolderNameField({ folders }: { folders: FolderDialog }) {
  const text = useTranslations("media");

  return (
    <label className="form-control">
      <span className="label">{text("folderName")}</span>
      <input
        className="input"
        autoFocus
        maxLength={100}
        required
        value={folders.folderName}
        onChange={(event) => folders.setFolderName(event.target.value)}
      />
    </label>
  );
}

function FolderDestinationField({
  folders,
  dialog,
}: {
  folders: FolderDialog;
  dialog: NonNullable<FolderDialog["folderDialog"]>;
}) {
  const text = useTranslations("media");

  return (
    <div className="grid gap-2">
      <span className="label">{text("parentFolder")}</span>
      <FolderDestination
        key={`${dialog.action}-${dialog.folder?.id ?? "assets"}`}
        initialFolderId={folders.folderParentId || null}
        excludedFolderId={dialog.folder?.id}
        onSelect={(id) => folders.setFolderParentId(id ?? "")}
      />
    </div>
  );
}

function FolderFormActions({ folders }: { folders: FolderDialog }) {
  const text = useTranslations("media");
  const action = folders.folderDialog?.action;

  return (
    <div className="mt-2 flex flex-wrap justify-end gap-2">
      <AdminButton
        type="button"
        variant="ghost"
        disabled={folders.folderPending}
        onClick={folders.closeDialog}
      >
        {text("cancel")}
      </AdminButton>
      <AdminButton type="submit" disabled={folders.folderPending}>
        {action === "moveAssets" ? text("moveSelected") : text("saveFolder")}
      </AdminButton>
    </div>
  );
}

function FolderDeleteConfirm({ folders }: { folders: FolderDialog }) {
  const text = useTranslations("media");
  const { deleteFolderDialog } = folders;

  return (
    <ConfirmDialog
      open={deleteFolderDialog.open}
      title={text("deleteFolder")}
      confirmLabel={text("deleteFolder")}
      confirmColor="error"
      loading={deleteFolderDialog.pending}
      error={deleteFolderDialog.error}
      onConfirmAction={() => deleteFolderDialog.run(folders.deleteFolder)}
      onCancelAction={deleteFolderDialog.hide}
    >
      {text("deleteFolderDescription")}
    </ConfirmDialog>
  );
}
