"use client";

import { useRef } from "react";

import { useSession } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { ThemeToggle } from "@/ui/components/ThemeToggle";
import { useStickyScrolled } from "@/ui/hooks/useStickyScrolled";

import { Breadcrumbs } from "../Breadcrumbs";
import { CommandPalette } from "../CommandPalette";
import { UserMenu } from "../UserMenu";
import { LanguageMenu } from "./LanguageMenu";
import { NavigationTrigger } from "./NavigationTrigger";
import { useTopbarSize } from "./Topbar.hooks";

import type { UserWithRole } from "./Topbar.types";

export default function Topbar({
  mobileNavOpen,
  accountName,
  accountRole,
  onMobileNavOpenAction,
  onEditorActionsSlotAction,
}: {
  mobileNavOpen: boolean;
  accountName?: string | null;
  accountRole?: string | null;
  onMobileNavOpenAction: () => void;
  onEditorActionsSlotAction?: (slot: HTMLElement | null) => void;
}) {
  const translate = useTranslations();

  const { data } = useSession();
  const scrolled = useStickyScrolled();
  const user = data?.user as UserWithRole | undefined;

  const headerRef = useRef<HTMLElement>(null);
  useTopbarSize(headerRef);

  return (
    <header ref={headerRef} className="admin-topbar" data-scrolled={scrolled}>
      <a href="#admin-content" className="admin-skip-link">
        {translate("general.skipToContent")}
      </a>
      <div className="admin-topbar-row">
        <NavigationTrigger
          mobileNavOpen={mobileNavOpen}
          onOpenAction={onMobileNavOpenAction}
        />
        <Breadcrumbs />
        <div className="admin-topbar-controls">
          <CommandPalette role={accountRole} />
          <LanguageMenu />
          <ThemeToggle />
          <UserMenu
            name={user?.name || user?.email || accountName || "Account"}
            image={user?.image ?? undefined}
            role={user?.role ?? accountRole ?? undefined}
          />
        </div>
      </div>
      <div
        id="admin-editor-header-actions"
        className="admin-header-actions-slot"
        ref={onEditorActionsSlotAction}
      />
    </header>
  );
}
