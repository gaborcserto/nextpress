import { useState } from "react";
import { z } from "zod";

import { jsonFetcher } from "@/lib/api";
import { ApiRequestError } from "@/lib/api/client";
import { apiErrorMessageKey } from "@/lib/i18n/errors";
import { showToast } from "@/ui/utils";

import { readMenus, menusEndpoint } from "./use-menu-library";

import type { NavigationMenuInput } from "@nextpress/shared/api-contracts";

import type { Menu, MenuTranslate } from "./menu-types";
import type { MenuFeedback } from "./use-menu-feedback";

type SaveOptions = {
  saved: Menu | undefined;
  draft: NavigationMenuInput;
  setMenus: (menus: Menu[]) => void;
  selectMenu: (id: string, available?: Menu[]) => void;
  translate: MenuTranslate;
  feedback: MenuFeedback;
};

// Saves the draft as an update of the selected menu, or as a new menu, then reloads
// the list and selects the stored menu. A version conflict is reported distinctly.
export function useMenuSave({
  saved,
  draft,
  setMenus,
  selectMenu,
  translate,
  feedback,
}: SaveOptions) {
  const [pending, setPending] = useState<"save" | null>(null);

  async function persist() {
    setPending("save");
    feedback.setError("");
    feedback.setMessage("");

    try {
      const body = saved
        ? {
            action: "update",
            id: saved.id,
            version: saved.version,
            menu: draft,
          }
        : { action: "create", menu: draft };

      const result = await jsonFetcher<unknown>(menusEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const { id } = z.object({ id: z.string() }).parse(result);
      const available = await readMenus();

      setMenus(available);
      selectMenu(id, available);
      showToast(translate("menus.saved"));
    } catch (failure) {
      showToast(
        translate(
          failure instanceof ApiRequestError && failure.status === 409
            ? "menus.conflict"
            : apiErrorMessageKey(failure, "menus.operationFailed"),
        ),
        "error",
      );
    } finally {
      setPending(null);
    }
  }

  return { pending, persist };
}
