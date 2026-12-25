import { HOMEPAGE_LIMITS } from "@nextpress/shared/homepage-settings";

import { useTranslations } from "@/lib/i18n/use-translations";
import { AdminButton, Input, Section, ToggleRow } from "@/ui/primitives";

import type { AnnouncementState } from "./useAnnouncementSettings";

/**
 * Site-wide announcement. Disabled, it is only a header with its switch; enabling it reveals the
 * configuration below, and the page's Save changes action stores both.
 */
export function AnnouncementSettings({
  announcement,
}: {
  announcement: AnnouncementState;
}) {
  const translate = useTranslations();
  const { draft, pending, loadFailed, patch, retry } = announcement;

  return (
    <Section
      title={translate("announcement.title")}
      desc={translate("announcement.description")}
      headerAside={
        draft ? (
          // The header wraps the switch below the title when they do not fit side by side; max-w-full keeps a long label inside the card.
          <div className="max-w-full">
            <ToggleRow
              id="announcement-enabled"
              label={translate("announcement.enabled")}
              checked={draft.enabled}
              disabled={pending}
              onChangeAction={(checked) => patch({ enabled: checked })}
            />
          </div>
        ) : null
      }
    >
      {loadFailed ? (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>{translate("announcement.loadError")}</p>
          <AdminButton onClick={retry}>
            {translate("general.actions.retry")}
          </AdminButton>
        </div>
      ) : null}
      {!loadFailed && !draft ? (
        <p role="status">{translate("general.loading")}</p>
      ) : null}
      {draft?.enabled ? (
        <AnnouncementFields
          draft={draft}
          pending={pending}
          onPatchAction={patch}
        />
      ) : null}
    </Section>
  );
}

function AnnouncementFields({
  draft,
  pending,
  onPatchAction,
}: {
  draft: NonNullable<AnnouncementState["draft"]>;
  pending: boolean;
  onPatchAction: AnnouncementState["patch"];
}) {
  const translate = useTranslations();

  return (
    <fieldset disabled={pending} className="grid min-w-0 gap-4">
      <Input
        id="announcement-text"
        label={translate("announcement.text")}
        hint={translate("announcement.textHint", {
          max: HOMEPAGE_LIMITS.announcementText,
        })}
        value={draft.text}
        maxLength={HOMEPAGE_LIMITS.announcementText}
        fullWidth
        onChange={(event) => onPatchAction({ text: event.target.value })}
      />
      <div className="admin-settings-info-grid">
        <Input
          id="announcement-link-label"
          label={translate("announcement.linkLabel")}
          value={draft.linkLabel}
          maxLength={HOMEPAGE_LIMITS.announcementLinkLabel}
          fullWidth
          onChange={(event) => onPatchAction({ linkLabel: event.target.value })}
        />
        <Input
          id="announcement-link-url"
          label={translate("announcement.linkUrl")}
          hint={translate("announcement.linkUrlHint")}
          type="url"
          inputMode="url"
          value={draft.linkUrl}
          maxLength={HOMEPAGE_LIMITS.announcementUrl}
          fullWidth
          onChange={(event) => onPatchAction({ linkUrl: event.target.value })}
        />
      </div>
      <ToggleRow
        id="announcement-dismissible"
        label={translate("announcement.dismissible")}
        checked={draft.dismissible}
        onChangeAction={(checked) => onPatchAction({ dismissible: checked })}
      />
    </fieldset>
  );
}
