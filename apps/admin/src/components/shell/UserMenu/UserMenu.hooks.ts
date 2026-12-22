import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { signOut } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { showToast } from "@/ui/utils";

export function useSignOut() {
  const translate = useTranslations();
  const router = useRouter();

  return useCallback(async () => {
    try {
      const { error } = await signOut();

      if (error) {
        showToast(translate("auth.signOutFailed"), "error");

        return;
      }

      router.replace("/auth/sign-in");
    } catch {
      showToast(translate("auth.signOutFailed"), "error");
      console.error("Sign out failed");
    }
  }, [router, translate]);
}
