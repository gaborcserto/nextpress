import { cookies } from "next/headers";

import { LocaleProvider, PreferenceProvider } from "@/lib/i18n/client";
import { isColorMode } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";
import { getPublicSiteSettingsForLayout } from "@/lib/settings/public-site-settings.server";
import { searchEngineIndexingAllowed, siteOrigin } from "@/lib/settings/seo";
import { resolveWebsiteAppearance } from "@/lib/website-appearance";
import { WebsiteTemplateProvider } from "@/lib/website-template-context";

import { publicFontClassNames } from "./public-fonts";

import type { Metadata } from "next";

import "./globals.css";
import "../templates/minimal/minimal.tokens.css";
import "../templates/magazine/magazine.tokens.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSiteSettingsForLayout();

  return {
    metadataBase: siteOrigin(),
    title: settings.siteName,
    description: settings.siteDescription,
    robots: {
      index: searchEngineIndexingAllowed(settings.discovery),
      follow: true,
    },
    openGraph: { siteName: settings.siteName, type: "website" },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings = await getPublicSiteSettingsForLayout();
  const appearance = resolveWebsiteAppearance(settings.appearance);
  const locale = await getLocale();
  const siteMode = settings.appearance?.colorMode;
  const savedMode = (await cookies()).get("np-color-mode")?.value;
  let preference = isColorMode(siteMode) ? siteMode : "system";

  if (isColorMode(savedMode)) {
    preference = savedMode;
  }

  return (
    <html
      lang={locale}
      data-scroll-behavior="smooth"
      className={publicFontClassNames(appearance.websiteTemplate)}
      data-website-template={appearance.websiteTemplate}
      data-color-mode={preference}
      style={appearance.accent}
    >
      <body>
        <LocaleProvider locale={locale}>
          <WebsiteTemplateProvider template={appearance.websiteTemplate}>
            <PreferenceProvider mode={preference}>
              {children}
            </PreferenceProvider>
          </WebsiteTemplateProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
