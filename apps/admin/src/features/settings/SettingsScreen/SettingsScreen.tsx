"use client";

import {
  PostListingModeSchema,
  PostsPerPageSchema,
  type Appearance,
} from "@nextpress/shared";
import {
  DEFAULT_SITE_DATE_TIME,
  SiteDateTimeSchema,
} from "@nextpress/shared/site-date-time";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  FaApple,
  FaDiscord,
  FaFacebook,
  FaGithub,
  FaGoogle,
  FaSave,
  FaTwitter,
} from "react-icons/fa";

import { ROLES, type RoleName } from "@/lib/auth/roles";
import { useTranslations } from "@/lib/i18n/use-translations";
import { DataListLoading } from "@/ui/components/DataList";
import {
  AdminAsyncButton,
  AdminButton,
  Alert,
  ExpandablePanel,
  Field,
  FormGrid12,
  Input,
  Section,
  Select,
  Toggle,
} from "@/ui/primitives";
import { Badge } from "@/ui/primitives/Badge";
import { AdminPageLayout } from "@/ui/shell/AdminPageLayout";
import { showToast } from "@/ui/utils";

import { AnnouncementSettings } from "./AnnouncementSettings";
import AppearanceSettings from "./AppearanceSettings";
import { DateTimeSettings } from "./DateTimeSettings";
import { useSettingsScreen } from "./SettingsScreen.hooks";
import { useAnnouncementSettings } from "./useAnnouncementSettings";

import type { OAuthProviderName } from "@/lib/auth/oauth-providers";

import type {
  ProviderCredentialUpdates,
  SettingsFormValues,
} from "./SettingsScreen.types";

const providerPresentation = {
  apple: { name: "Apple", icon: FaApple },
  discord: { name: "Discord", icon: FaDiscord },
  facebook: { name: "Facebook", icon: FaFacebook },
  github: { name: "GitHub", icon: FaGithub },
  google: { name: "Google", icon: FaGoogle },
  twitter: { name: "Twitter", icon: FaTwitter },
} satisfies Record<OAuthProviderName, { name: string; icon: typeof FaApple }>;

/** Section ids that older links and bookmarks still use; each now names a panel on the single page. */
const legacySectionAnchors = new Set([
  "settings-general",
  "settings-publishing",
  "settings-authentication",
  "settings-appearance",
]);

function updateProviderAtIndex(
  previous: SettingsFormValues,
  index: number,
  patch: Partial<SettingsFormValues["oauthProviders"][number]>,
): SettingsFormValues {
  const oauthProviders = [...previous.oauthProviders];
  oauthProviders[index] = { ...oauthProviders[index], ...patch };

  return { ...previous, oauthProviders };
}

function readCredentialUpdates(
  form: HTMLFormElement,
  providers: readonly OAuthProviderName[],
) {
  const data = new FormData(form);
  const updates: ProviderCredentialUpdates = {};

  for (const provider of providers) {
    const clientSecret = data.get(`clientSecret:${provider}`);
    const update = {
      ...(typeof clientSecret === "string" && clientSecret
        ? { clientSecret }
        : {}),
    };

    if (Object.keys(update).length) {
      updates[provider] = update;
    }
  }

  return updates;
}

/** Opens every collapsed disclosure around an element, so a validation message can be shown. */
function revealCollapsedAncestors(element: HTMLElement) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) {
      node.open = true;
    }
  }
}

export default function SettingsScreen({
  timeZones = ["UTC"],
}: {
  timeZones?: readonly string[];
}) {
  const router = useRouter();
  const text = useTranslations("settings");
  const credentialForm = useRef<HTMLFormElement>(null);
  const [credentialsDirty, setCredentialsDirty] = useState(false);
  const [appearance, setAppearance] = useState<Appearance | null>(null);
  const [appearanceDirty, setAppearanceDirty] = useState(false);
  const announcement = useAnnouncementSettings();
  const {
    form,
    setForm,
    loading,
    saving,
    error,
    save,
    loaded,
    loadError,
    savedDateTime,
    dirty,
    retry,
  } = useSettingsScreen("SUBSCRIBER");
  const dateTime = form.dateTime ?? DEFAULT_SITE_DATE_TIME;
  const dateTimeDirty =
    JSON.stringify(dateTime) !== JSON.stringify(savedDateTime);

  const unsavedChanges =
    dirty || credentialsDirty || appearanceDirty || announcement.dirty;

  // Stable across renders: the appearance panel reloads only when its own retry changes.
  const updateAppearance = useCallback(
    (selection: Appearance, changed: boolean) => {
      setAppearance(selection);
      setAppearanceDirty(changed);
    },
    [],
  );

  useEffect(() => {
    if (!unsavedChanges) {
      return;
    }

    function preventLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }

    window.addEventListener("beforeunload", preventLeaving);

    return () => window.removeEventListener("beforeunload", preventLeaving);
  }, [unsavedChanges]);

  useEffect(() => {
    const id = window.location.hash.slice(1);

    if (!loaded || !legacySectionAnchors.has(id)) {
      return;
    }

    document.getElementById(id)?.scrollIntoView?.({ block: "start" });
  }, [loaded]);

  const postsPerPageInvalid = !PostsPerPageSchema.safeParse(form.postsPerPage)
    .success;

  function updateCredentialsDirty(event: FormEvent<HTMLFormElement>) {
    if (
      event.target instanceof HTMLInputElement &&
      event.target.type === "password"
    ) {
      const updates = readCredentialUpdates(
        event.currentTarget,
        form.oauthProviders.map(({ provider }) => provider),
      );
      setCredentialsDirty(Object.keys(updates).length > 0);
    }
  }

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!credentialForm.current || saving) {
      return;
    }

    if (!SiteDateTimeSchema.safeParse(dateTime).success) {
      document.getElementById("site-time-zone")?.focus();

      return;
    }

    // Every mounted control takes part in the save, including values inside collapsed panels.
    const invalidInput = Array.from(credentialForm.current.elements).find(
      (control) =>
        control instanceof HTMLInputElement &&
        control.willValidate &&
        !control.validity.valid,
    );

    if (invalidInput instanceof HTMLInputElement) {
      revealCollapsedAncestors(invalidInput);
      invalidInput.reportValidity();

      return;
    }

    const credentials = readCredentialUpdates(
      credentialForm.current,
      form.oauthProviders.map((provider) => provider.provider),
    );

    if (!(await save(credentials, appearance ?? undefined))) {
      return;
    }

    for (const [provider, submitted] of Object.entries(credentials)) {
      const input = credentialForm.current?.elements.namedItem(
        `clientSecret:${provider}`,
      );

      if (
        input instanceof HTMLInputElement &&
        input.value === submitted.clientSecret
      ) {
        input.value = "";
      }
    }

    const formElement = credentialForm.current;

    if (formElement) {
      const remaining = readCredentialUpdates(
        formElement,
        form.oauthProviders.map(({ provider }) => provider),
      );
      setCredentialsDirty(Object.keys(remaining).length > 0);
    }

    setAppearanceDirty(false);

    if (!(await announcement.save())) {
      return;
    }

    router.refresh();
    showToast(text("saved"), "success");
  };

  if (loading && !loaded) {
    return (
      <AdminPageLayout title={text("title")} workspace="settings">
        <DataListLoading label={text("title")} message={text("loading")} />
      </AdminPageLayout>
    );
  }

  if (!loaded) {
    return (
      <AdminPageLayout title={text("title")} workspace="settings">
        <Alert
          message={loadError ? text("loadError") : text("notLoaded")}
          status="error"
        />
        <AdminButton onClick={() => void retry()}>{text("retry")}</AdminButton>
      </AdminPageLayout>
    );
  }

  const enabledProviders = form.oauthProviders.filter(
    ({ enabled }) => enabled,
  ).length;

  return (
    <AdminPageLayout
      title={text("title")}
      workspace="settings"
      description={text("description")}
      actions={
        <AdminAsyncButton
          type="submit"
          form="admin-settings-form"
          color="primary"
          loading={saving}
          disabled={loading || !!loadError}
          icon={FaSave}
        >
          <span className="min-w-0">{text("save")}</span>
        </AdminAsyncButton>
      }
    >
      <div className="admin-settings-workspace">
        <form
          id="admin-settings-form"
          ref={credentialForm}
          noValidate
          onChange={updateCredentialsDirty}
          onSubmit={(event) => void saveSettings(event)}
          className="grid min-w-0 gap-6"
        >
          <Alert
            message={loadError ? text("loadError") : null}
            status="error"
          />
          {loadError && (
            <AdminAsyncButton loading={loading} onClick={() => void retry()}>
              {text("retryLoad")}
            </AdminAsyncButton>
          )}
          <Alert message={error ? text("saveError") : null} status="error" />
          <fieldset disabled={saving} className="min-w-0">
            <div className="admin-settings-frame">
              <div className="admin-settings-columns">
                <div className="admin-settings-column">
                  <div
                    id="settings-general"
                    data-slot="site"
                    className="admin-settings-slot"
                  >
                    <Section
                      title={text("siteInfo")}
                      desc={text("siteInfoDescription")}
                    >
                      <div className="admin-settings-info-grid">
                        <Field label={text("siteName")} htmlFor="site-name">
                          <Input
                            id="site-name"
                            fullWidth
                            required
                            maxLength={200}
                            value={form.siteName}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                siteName: event.target.value,
                              }))
                            }
                          />
                        </Field>
                        <Field
                          label={text("descriptionLabel")}
                          htmlFor="site-description"
                        >
                          <Input
                            id="site-description"
                            fullWidth
                            maxLength={1000}
                            value={form.siteDescription}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                siteDescription: event.target.value,
                              }))
                            }
                          />
                        </Field>
                        <div className="admin-settings-span-full">
                          <Field
                            label={text("siteUrl")}
                            htmlFor="site-url"
                            hint={text("canonicalHint")}
                          >
                            <Input
                              id="site-url"
                              type="url"
                              fullWidth
                              maxLength={2000}
                              value={form.siteUrl}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  siteUrl: event.target.value,
                                }))
                              }
                            />
                          </Field>
                        </div>
                        <div className="admin-settings-span-full">
                          <Field label={text("ogImage")} htmlFor="og-image-url">
                            <Input
                              id="og-image-url"
                              type="url"
                              fullWidth
                              maxLength={2000}
                              value={form.ogImageUrl}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  ogImageUrl: event.target.value,
                                }))
                              }
                            />
                          </Field>
                        </div>
                      </div>
                    </Section>
                  </div>
                  <div
                    id="settings-appearance"
                    data-slot="appearance"
                    className="admin-settings-slot"
                  >
                    <AppearanceSettings onChangeAction={updateAppearance} />
                  </div>
                  <div data-slot="announcement" className="admin-settings-slot">
                    <AnnouncementSettings announcement={announcement} />
                  </div>
                </div>
                <div className="admin-settings-column">
                  <div data-slot="date-time" className="admin-settings-slot">
                    <DateTimeSettings
                      value={dateTime}
                      timeZones={timeZones}
                      dirty={dateTimeDirty}
                      onChange={(value) =>
                        setForm((current) => ({ ...current, dateTime: value }))
                      }
                      onCancel={() =>
                        setForm((current) => ({
                          ...current,
                          dateTime: savedDateTime,
                        }))
                      }
                    />
                  </div>
                  <div
                    id="settings-publishing"
                    data-slot="publishing"
                    className="admin-settings-slot"
                  >
                    <Section
                      title={text("publishing")}
                      desc={text("publishingDescription")}
                    >
                      <div className="admin-settings-field-grid">
                        <Field
                          label={text("listingMode")}
                          htmlFor="post-listing-mode"
                        >
                          <Select
                            id="post-listing-mode"
                            fullWidth
                            value={form.postListingMode}
                            options={[
                              {
                                value: "PAGINATION",
                                label: text("pagination"),
                              },
                              { value: "LOAD_MORE", label: text("loadMore") },
                            ]}
                            onChangeAction={(value) => {
                              const parsed =
                                PostListingModeSchema.safeParse(value);

                              if (parsed.success) {
                                setForm((current) => ({
                                  ...current,
                                  postListingMode: parsed.data,
                                }));
                              }
                            }}
                          />
                        </Field>
                        <Field
                          label={text("postsPerBatch")}
                          htmlFor="posts-per-page"
                        >
                          <Input
                            id="posts-per-page"
                            type="number"
                            fullWidth
                            required
                            min={1}
                            max={50}
                            step={1}
                            hint={text("postsPerBatchHint")}
                            error={
                              postsPerPageInvalid
                                ? text("postsPerBatchError")
                                : undefined
                            }
                            value={form.postsPerPage}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                postsPerPage:
                                  event.target.value === ""
                                    ? ""
                                    : event.target.valueAsNumber,
                              }))
                            }
                          />
                        </Field>
                      </div>
                    </Section>
                  </div>
                  <div
                    id="settings-authentication"
                    data-slot="account"
                    className="admin-settings-slot"
                  >
                    <Section
                      title={text("accountDefaults")}
                      desc={text("accountDefaultsDescription")}
                      className="admin-settings-account-defaults"
                    >
                      <FormGrid12>
                        <Field
                          label={text("defaultRole")}
                          htmlFor="default-user-role"
                          span={6}
                        >
                          <Select
                            id="default-user-role"
                            fullWidth
                            value={form.defaultUserRole}
                            options={ROLES.map((role) => ({
                              value: role,
                              label: text(
                                `roles.${role.toLowerCase()}` as
                                  | "roles.admin"
                                  | "roles.editor"
                                  | "roles.author"
                                  | "roles.subscriber",
                              ),
                            }))}
                            onChangeAction={(value) =>
                              setForm((current) => ({
                                ...current,
                                defaultUserRole: value as RoleName,
                              }))
                            }
                          />
                        </Field>
                      </FormGrid12>
                    </Section>
                  </div>
                  <div data-slot="oauth" className="admin-settings-slot">
                    <ExpandablePanel
                      title={text("oauth")}
                      description={text("oauthDescription")}
                      meta={
                        form.oauthProviders.length ? (
                          <Badge>
                            {text("oauthSummary", {
                              enabled: enabledProviders,
                              total: form.oauthProviders.length,
                            })}
                          </Badge>
                        ) : null
                      }
                    >
                      <div className="admin-provider-list">
                        {form.oauthProviders.length ? (
                          form.oauthProviders.map((provider, index) => {
                            const configured =
                              provider.hasClientId && provider.hasClientSecret;
                            const { name, icon: ProviderIcon } =
                              providerPresentation[provider.provider];

                            return (
                              <ExpandablePanel
                                key={provider.provider}
                                variant="nested"
                                icon={
                                  <ProviderIcon
                                    aria-hidden="true"
                                    className="size-4 shrink-0"
                                  />
                                }
                                title={name}
                                meta={
                                  <>
                                    <Badge
                                      className={
                                        configured
                                          ? undefined
                                          : "admin-badge-muted"
                                      }
                                    >
                                      {configured
                                        ? text("configured")
                                        : text("credentialsRequired")}
                                    </Badge>
                                    <Badge
                                      className={
                                        provider.enabled
                                          ? undefined
                                          : "admin-badge-muted"
                                      }
                                    >
                                      {provider.enabled
                                        ? text("enabled")
                                        : text("disabled")}
                                    </Badge>
                                  </>
                                }
                              >
                                <fieldset className="admin-provider-fields">
                                  <Toggle
                                    aria-label={`${text("enableProvider")} ${provider.provider}`}
                                    checked={provider.enabled}
                                    onChangeAction={(enabled) =>
                                      setForm((current) =>
                                        updateProviderAtIndex(current, index, {
                                          enabled,
                                        }),
                                      )
                                    }
                                    inlineLabel={text("allowSignIn")}
                                  />
                                  <Input
                                    label={`${provider.provider} ${text("clientId")}`}
                                    fullWidth
                                    maxLength={2000}
                                    value={provider.clientId}
                                    placeholder={
                                      provider.hasClientId
                                        ? text("configuredValue")
                                        : ""
                                    }
                                    onChange={(event) =>
                                      setForm((current) =>
                                        updateProviderAtIndex(current, index, {
                                          clientId: event.target.value,
                                        }),
                                      )
                                    }
                                  />
                                  <Field
                                    label={`${provider.provider} ${text("newSecret")}`}
                                    htmlFor={`oauth-${provider.provider}-secret`}
                                  >
                                    <input
                                      id={`oauth-${provider.provider}-secret`}
                                      className="input w-full max-w-full"
                                      type="password"
                                      maxLength={10000}
                                      name={`clientSecret:${provider.provider}`}
                                      autoComplete="new-password"
                                      placeholder={
                                        provider.hasClientSecret
                                          ? text("configuredSecret")
                                          : text("required")
                                      }
                                    />
                                  </Field>
                                </fieldset>
                              </ExpandablePanel>
                            );
                          })
                        ) : (
                          <p className="text-sm text-(--text-muted)">
                            {text("noProviders")}
                          </p>
                        )}
                      </div>
                    </ExpandablePanel>
                  </div>
                </div>
              </div>
            </div>
            <div className="admin-settings-save">
              <p
                role="status"
                className="text-sm font-medium text-(--text-muted)"
              >
                {saving
                  ? text("saving")
                  : unsavedChanges
                    ? text("unsaved")
                    : ""}
              </p>
            </div>
          </fieldset>
        </form>
      </div>
    </AdminPageLayout>
  );
}
