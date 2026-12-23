import { useRouter } from "next/navigation";
import { useState } from "react";
import { FaPlus } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";

import {
  CommandPaletteDialog,
  CommandPaletteTrigger,
} from "./CommandPaletteParts";
import { type PaletteCommand } from "./CommandPaletteResults";
import { useCommandShortcut } from "./use-command-shortcut";
import { useContentMatches } from "./use-content-matches";
import {
  administrationItems,
  editorialNavigationItems,
} from "../Sidebar/Sidebar.navigation";

import type { KeyboardEvent } from "react";

import type { AdminMessageKey } from "@/lib/i18n/messages";

export function CommandPalette({ role }: { role: string | null | undefined }) {
  const translate = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  function openPalette() {
    setQuery("");
    setOpen(true);
  }

  function closePalette() {
    setOpen(false);
  }

  useCommandShortcut(openPalette);

  const commands = paletteCommands(role, translate);
  const normalizedQuery = query.trim().toLowerCase();
  const matches = commands.filter(({ label }) =>
    label.toLowerCase().includes(normalizedQuery),
  );
  const contentMatches = useContentMatches({ open, query, role });

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const first = matches[0]?.href ?? contentMatches[0]?.href;

    if (event.key !== "Enter" || !first) {
      return;
    }

    event.preventDefault();
    closePalette();
    router.push(first);
  }

  return (
    <>
      <CommandPaletteTrigger onOpenAction={openPalette} />
      <CommandPaletteDialog
        open={open}
        query={query}
        onQueryChangeAction={setQuery}
        onKeyDownAction={handleSearchKeyDown}
        onCloseAction={closePalette}
        matches={matches}
        contentMatches={contentMatches}
      />
    </>
  );
}

function paletteCommands(
  role: string | null | undefined,
  translate: (key: AdminMessageKey) => string,
): PaletteCommand[] {
  const navigation = [
    ...editorialNavigationItems(role),
    ...(role === "ADMIN" ? administrationItems : []),
  ].map(({ href, label, icon }) => ({
    href,
    label: translate(label),
    Icon: icon,
  }));

  if (!role || role === "SUBSCRIBER") {
    return navigation;
  }

  return [
    ...navigation,
    {
      href: "/admin/posts/new",
      label: translate("dashboard.createPost"),
      Icon: FaPlus,
    },
    {
      href: "/admin/pages/new",
      label: translate("dashboard.createPage"),
      Icon: FaPlus,
    },
  ];
}
