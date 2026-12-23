import { Sidebar } from "../Sidebar";

import type { RefObject } from "react";

import type { RoleName } from "@/lib/auth/roles";

type AdminRailProps = {
  role: RoleName | null;
  collapsed: boolean;
  onToggle: () => void;
  railRef: RefObject<HTMLDivElement | null>;
};

// The desktop navigation rail. Its ref lets the focus logic return to the current item.
export function AdminRail({
  role,
  collapsed,
  onToggle,
  railRef,
}: AdminRailProps) {
  return (
    <div className="admin-rail" data-collapsed={collapsed} ref={railRef}>
      <Sidebar
        role={role}
        collapsed={collapsed}
        onToggleCollapsedAction={onToggle}
      />
    </div>
  );
}
