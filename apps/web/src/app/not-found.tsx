import { getPublicStatusShell } from "@/components/public-shell/PublicWebsiteShell/public-status-shell.server";
import { PublicNotFoundContent } from "@/components/public-status/PublicNotFoundContent";

/**
 * The active template's shell wraps the 404 when site settings load. Otherwise the Base content
 * renders alone, so a configuration or API outage cannot make the not-found page fail too.
 */
export default async function NotFound() {
  const shell = await getPublicStatusShell();

  if (!shell) {
    return <PublicNotFoundContent />;
  }

  const { Shell } = shell.views;

  return (
    <Shell siteName={shell.siteName} menus={shell.menus}>
      <PublicNotFoundContent />
    </Shell>
  );
}
