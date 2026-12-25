import {
  DISCOVERY_PATHS,
  RSS_POST_LIMITS,
  effectiveDiscovery,
  type DiscoverySettings,
  type RssContentMode,
} from "@nextpress/shared/discovery-settings";

import { useTranslations } from "@/lib/i18n/use-translations";
import {
  AdminButton,
  Input,
  Section,
  SegmentedControl,
  ToggleRow,
} from "@/ui/primitives";

import { DiscoveryEndpoint } from "./DiscoveryEndpoint";

import type { DiscoveryState } from "./useDiscoverySettings";

/**
 * Search indexing, the read-only sitemap and robots.txt addresses, and the RSS feed. Every control
 * saves through the page's Save changes action. A deployment restriction disables indexing here,
 * and dependent RSS controls stay editable but disabled while the feed is off.
 */
export function SeoDiscoverySettings({
  discovery,
}: {
  discovery: DiscoveryState;
}) {
  const translate = useTranslations();
  const { draft, view, pending, loadFailed, retry } = discovery;

  return (
    <div
      id="settings-seo"
      data-slot="seo-discovery"
      className="admin-settings-slot"
    >
      <Section
        title={translate("seoDiscovery.title")}
        desc={translate("seoDiscovery.description")}
      >
        {loadFailed ? (
          <div role="alert" className="grid justify-items-start gap-3">
            <p>{translate("seoDiscovery.loadError")}</p>
            <AdminButton onClick={retry}>
              {translate("general.actions.retry")}
            </AdminButton>
          </div>
        ) : null}
        {!loadFailed && (!draft || !view) ? (
          <p role="status">{translate("general.loading")}</p>
        ) : null}
        {draft && view ? (
          <DiscoveryFields
            draft={draft}
            discovery={discovery}
            permitted={view.deployment.searchEngineIndexingPermitted}
            origin={view.publicOrigin}
            pending={pending}
          />
        ) : null}
      </Section>
    </div>
  );
}

type DiscoveryFieldsProps = {
  draft: DiscoverySettings;
  discovery: DiscoveryState;
  permitted: boolean;
  origin: string | null;
  pending: boolean;
};

function DiscoveryFields({
  draft,
  discovery,
  permitted,
  origin,
  pending,
}: DiscoveryFieldsProps) {
  const translate = useTranslations();
  const effective = effectiveDiscovery(draft, permitted);

  return (
    <fieldset disabled={pending} className="grid min-w-0 gap-6">
      <div className="grid min-w-0 gap-3">
        <ToggleRow
          id="seo-indexing"
          label={translate("seoDiscovery.indexing")}
          note={
            permitted
              ? translate(
                  draft.searchEngineIndexing
                    ? "seoDiscovery.indexingOn"
                    : "seoDiscovery.indexingOff",
                )
              : translate("seoDiscovery.indexingRestricted")
          }
          checked={draft.searchEngineIndexing}
          disabled={!permitted}
          onChangeAction={(checked) =>
            discovery.patch({ searchEngineIndexing: checked })
          }
        />
        <p className="text-sm text-(--text-muted)">
          {translate("seoDiscovery.effectiveState")}:{" "}
          {effective.searchEngineIndexing
            ? translate("seoDiscovery.stateAllowed")
            : permitted
              ? translate("seoDiscovery.stateOff")
              : translate("seoDiscovery.stateRestricted")}
        </p>
      </div>

      <DiscoveryEndpoint
        name={translate("seoDiscovery.sitemapTitle")}
        path={DISCOVERY_PATHS.sitemap}
        origin={origin}
        available={effective.searchEngineIndexing}
        status={
          effective.searchEngineIndexing
            ? translate("seoDiscovery.sitemapDescription")
            : translate("seoDiscovery.sitemapUnavailable")
        }
      />
      <DiscoveryEndpoint
        name={translate("seoDiscovery.robotsTitle")}
        path={DISCOVERY_PATHS.robots}
        origin={origin}
        available
        status={
          effective.searchEngineIndexing
            ? translate("seoDiscovery.robotsAllowed")
            : translate("seoDiscovery.robotsDisallowed")
        }
      />

      <RssFields draft={draft} discovery={discovery} />

      <DiscoveryEndpoint
        name={translate("seoDiscovery.feedTitle")}
        path={DISCOVERY_PATHS.rss}
        origin={origin}
        available={draft.rssEnabled}
        status={
          draft.rssEnabled
            ? translate("seoDiscovery.feedDescription")
            : translate("seoDiscovery.feedDisabled")
        }
      />
    </fieldset>
  );
}

function RssFields({
  draft,
  discovery,
}: {
  draft: DiscoverySettings;
  discovery: DiscoveryState;
}) {
  const translate = useTranslations();
  const enabled = draft.rssEnabled;
  const limitInvalid =
    !Number.isInteger(draft.rssPostLimit) ||
    draft.rssPostLimit < RSS_POST_LIMITS.min ||
    draft.rssPostLimit > RSS_POST_LIMITS.max;

  return (
    <div className="grid min-w-0 gap-4">
      <ToggleRow
        id="seo-rss-enabled"
        label={translate("seoDiscovery.rssEnabled")}
        checked={enabled}
        onChangeAction={(checked) => discovery.patch({ rssEnabled: checked })}
      />
      <div className="admin-settings-info-grid">
        <Input
          id="seo-rss-post-limit"
          type="number"
          min={RSS_POST_LIMITS.min}
          max={RSS_POST_LIMITS.max}
          step={1}
          required
          fullWidth
          disabled={!enabled}
          label={translate("seoDiscovery.postLimit")}
          hint={translate("seoDiscovery.postLimitHint", {
            min: RSS_POST_LIMITS.min,
            max: RSS_POST_LIMITS.max,
            default: RSS_POST_LIMITS.default,
          })}
          error={
            enabled && limitInvalid
              ? translate("seoDiscovery.postLimitError", {
                  min: RSS_POST_LIMITS.min,
                  max: RSS_POST_LIMITS.max,
                })
              : undefined
          }
          value={Number.isNaN(draft.rssPostLimit) ? "" : draft.rssPostLimit}
          onChange={(event) =>
            discovery.patch({ rssPostLimit: event.target.valueAsNumber })
          }
        />
        <SegmentedControl<RssContentMode>
          caption={translate("seoDiscovery.contentMode")}
          label={translate("seoDiscovery.contentMode")}
          value={draft.rssContentMode}
          disabled={!enabled}
          options={[
            { value: "summary", label: translate("seoDiscovery.summary") },
            { value: "full", label: translate("seoDiscovery.fullContent") },
          ]}
          onChangeAction={(rssContentMode) =>
            discovery.patch({ rssContentMode })
          }
        />
      </div>
      <ToggleRow
        id="seo-rss-footer-icon"
        label={translate("seoDiscovery.footerIcon")}
        checked={draft.rssFooterIcon}
        disabled={!enabled}
        onChangeAction={(checked) =>
          discovery.patch({ rssFooterIcon: checked })
        }
      />
    </div>
  );
}
