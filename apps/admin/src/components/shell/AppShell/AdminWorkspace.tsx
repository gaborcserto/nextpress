import { Topbar } from "../Topbar";

import type { Dispatch, ReactNode, SetStateAction } from "react";

import type { RoleName } from "@/lib/auth/roles";

type AdminWorkspaceProps = {
  children: ReactNode;
  role: RoleName | null;
  accountName?: string | null;
  navigationOpen: boolean;
  onOpenNavigation: () => void;
  onEditorHeaderSlot: Dispatch<SetStateAction<HTMLElement | null>>;
};

// The topbar above the page content. The content region is the skip target for keyboard users.
export function AdminWorkspace({
  children,
  role,
  accountName,
  navigationOpen,
  onOpenNavigation,
  onEditorHeaderSlot,
}: AdminWorkspaceProps) {
  return (
    <div className="admin-workspace">
      <Topbar
        mobileNavOpen={navigationOpen}
        accountName={accountName}
        accountRole={role}
        onMobileNavOpenAction={onOpenNavigation}
        onEditorActionsSlotAction={onEditorHeaderSlot}
      />
      <main id="admin-content" className="admin-content" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
