import { Topbar } from "../Topbar";

import type { Dispatch, ReactNode, SetStateAction } from "react";

import type { ShellAccount } from "../Topbar/Topbar.types";

type AdminWorkspaceProps = {
  children: ReactNode;
  account?: ShellAccount | null;
  navigationOpen: boolean;
  onOpenNavigation: () => void;
  onEditorHeaderSlot: Dispatch<SetStateAction<HTMLElement | null>>;
};

// The topbar above the page content. The content region is the skip target for keyboard users.
export function AdminWorkspace({
  children,
  account,
  navigationOpen,
  onOpenNavigation,
  onEditorHeaderSlot,
}: AdminWorkspaceProps) {
  return (
    <div className="admin-workspace">
      <Topbar
        mobileNavOpen={navigationOpen}
        account={account}
        onMobileNavOpenAction={onOpenNavigation}
        onEditorActionsSlotAction={onEditorHeaderSlot}
      />
      <main id="admin-content" className="admin-content" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
