import "./globals.css";
import { resolveSkin } from "@nextpress/shared";
import { cookies } from "next/headers";

import { AdminLocaleProvider } from "@/lib/i18n/admin-locale";
import { getAdminLocale } from "@/lib/i18n/server";
import { adminSkinId } from "@/lib/skin";
import { normalizeThemeCookie } from "@/lib/theme";
import { ThemePreferenceProvider } from "@/ui/components/ThemeToggle";
import { ToastHost } from "@/ui/primitives/ToastHost";

import { Providers } from "./providers";

import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "NextPress Admin" };

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const cookieStore = await cookies();
  const skin = resolveSkin(adminSkinId);
  const theme = normalizeThemeCookie(cookieStore.get("theme")?.value);
  const locale = await getAdminLocale();

  return (
    <html lang={locale} data-skin={skin.id} data-theme={theme}>
      <body suppressHydrationWarning>
        <AdminLocaleProvider locale={locale}>
          <ThemePreferenceProvider initialPreference={theme ?? "system"}>
            <Providers>{children}</Providers>
          </ThemePreferenceProvider>
          <ToastHost />
        </AdminLocaleProvider>
      </body>
    </html>
  );
}
