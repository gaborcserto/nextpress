import { FaExternalLinkAlt, FaRegCopy } from "react-icons/fa";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton } from "@/ui/primitives";
import { showToast } from "@/ui/utils";

type DiscoveryEndpointProps = {
  name: string;
  path: string;
  /** The canonical origin from SITE_URL; without it only the path can be shown. */
  origin: string | null;
  available: boolean;
  status: string;
};

/**
 * A read-only public address with copy and open actions. The full URL needs the canonical origin, so
 * without it the actions stay disabled and the page says why.
 */
export function DiscoveryEndpoint({
  name,
  path,
  origin,
  available,
  status,
}: DiscoveryEndpointProps) {
  const translate = useTranslations();
  const url = origin ? new URL(path, origin).href : null;
  const canUse = url !== null && available;

  async function copyUrl() {
    if (!url) {
      return;
    }

    try {
      await navigator.clipboard.writeText(url);
      showToast(translate("seoDiscovery.copied"), "success");
    } catch {
      showToast(translate("seoDiscovery.copyFailed"), "error");
    }
  }

  return (
    <div className="grid min-w-0 gap-2 border-t border-(--surface-border) pt-4">
      <p className="text-sm font-medium">{name}</p>
      <p className="text-sm text-(--text-muted)">{status}</p>
      <p
        className="min-w-0 break-all font-mono text-sm"
        data-testid="discovery-url"
      >
        {url ?? path}
      </p>
      {origin ? null : (
        <p className="text-sm text-(--text-muted)">
          {translate("seoDiscovery.originMissing")}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <AdminButton
          icon={FaRegCopy}
          disabled={!canUse}
          aria-label={translate("seoDiscovery.copyNamed", { name })}
          onClick={() => void copyUrl()}
        >
          {translate("seoDiscovery.copy")}
        </AdminButton>
        <AdminButton
          icon={FaExternalLinkAlt}
          disabled={!canUse}
          aria-label={translate("seoDiscovery.openNamed", { name })}
          onClick={() =>
            window.open(url ?? "", "_blank", "noopener,noreferrer")
          }
        >
          {translate("seoDiscovery.open")}
        </AdminButton>
      </div>
    </div>
  );
}
