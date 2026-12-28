"use client";

import { usePathname } from "next/navigation";
import { useRef, useState } from "react";

import { useTranslations } from "@/lib/i18n/use-translations";
import { useModalDialog } from "@/ui/hooks/useModalDialog";
import { EditorHeaderContext } from "@/ui/shell/EditorHeaderContext";

import { AdminRail } from "./AdminRail";
import { AdminWorkspace } from "./AdminWorkspace";
import { MobileNavigationDialog } from "./MobileNavigationDialog";
import {
  useMobileNavigation,
  useNavigationFocus,
} from "./use-mobile-navigation";
import { useIsDesktop, useSidebarCollapsed } from "./use-sidebar-state";

import type { ReactNode } from "react";

import type { RoleName } from "@/lib/auth/roles";

import type { ShellAccount } from "../Topbar/Topbar.types";

// The admin frame: the desktop rail, the topbar and content, and the mobile navigation dialog.
export default function AppShell({
  children,
  role,
  account,
}: {
  children: ReactNode;
  role: RoleName | null;
  account?: ShellAccount | null;
}) {
  const translate = useTranslations();
  const pathname = usePathname();
  const isDesktop = useIsDesktop();
  const sidebar = useSidebarCollapsed();
  const [editorHeaderSlot, setEditorHeaderSlot] = useState<HTMLElement | null>(
    null,
  );
  const navigation = useMobileNavigation(pathname, isDesktop);
  const dialogRef = useModalDialog(navigation.navigationOpen);
  const desktopNavRef = useRef<HTMLDivElement>(null);
  useNavigationFocus({
    navigationOpen: navigation.navigationOpen,
    isDesktop,
    dialogRef,
    desktopNavRef,
  });

  return (
    <EditorHeaderContext.Provider value={editorHeaderSlot}>
      <div className="admin-shell">
        <AdminRail
          role={role}
          collapsed={sidebar.collapsed}
          onToggle={sidebar.toggle}
          railRef={desktopNavRef}
        />
        <AdminWorkspace
          account={account}
          navigationOpen={navigation.navigationOpen}
          onOpenNavigation={navigation.open}
          onEditorHeaderSlot={setEditorHeaderSlot}
        >
          {children}
        </AdminWorkspace>
        <MobileNavigationDialog
          dialogRef={dialogRef}
          navigationOpen={navigation.navigationOpen}
          isDesktop={isDesktop}
          role={role}
          onClose={navigation.close}
          translate={translate}
        />
      </div>
    </EditorHeaderContext.Provider>
  );
}
