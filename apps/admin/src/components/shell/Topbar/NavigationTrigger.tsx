"use client";

import { FaBars } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { useInteractionReady } from "@/ui/hooks/useInteractionReady";
import { AdminButton } from "@/ui/primitives/Buttons";

import type { MouseEvent } from "react";

export function NavigationTrigger({
  mobileNavOpen,
  onOpenAction,
}: {
  mobileNavOpen: boolean;
  onOpenAction: () => void;
}) {
  const translate = useTranslations();
  const interactionReady = useInteractionReady();

  function openNavigation(event: MouseEvent<HTMLButtonElement>) {
    event.currentTarget.focus();
    onOpenAction();
  }

  return (
    <AdminButton
      type="button"
      variant="ghost"
      className="admin-button-square admin-nav-trigger"
      aria-label={translate("general.openNavigation")}
      aria-haspopup="dialog"
      aria-expanded={mobileNavOpen}
      aria-controls="admin-mobile-navigation"
      disabled={!interactionReady}
      onClick={openNavigation}
    >
      <FaBars size={18} aria-hidden="true" />
    </AdminButton>
  );
}
