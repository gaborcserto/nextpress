import { Field, Input, Section } from "@/ui/primitives";

import type {
  SettingsFormValues,
  SettingsScreenState,
  SettingsText,
} from "./SettingsScreen.types";

type SettingsSiteSectionProps = {
  form: SettingsFormValues;
  setForm: SettingsScreenState["setForm"];
  text: SettingsText;
};

type FieldProps = Pick<SettingsSiteSectionProps, "form" | "setForm" | "text">;

// Site name, description, canonical URL and the default share image.
export function SettingsSiteSection(props: SettingsSiteSectionProps) {
  return (
    <div id="settings-general" data-slot="site" className="admin-settings-slot">
      <Section
        title={props.text("siteInfo")}
        desc={props.text("siteInfoDescription")}
      >
        <div className="admin-settings-info-grid">
          <SiteIdentityFields {...props} />
          <SiteLinkFields {...props} />
        </div>
      </Section>
    </div>
  );
}

function SiteIdentityFields({ form, setForm, text }: FieldProps) {
  const update = (patch: Partial<SettingsFormValues>) =>
    setForm((current) => ({ ...current, ...patch }));

  return (
    <>
      <Field label={text("siteName")} htmlFor="site-name">
        <Input
          id="site-name"
          fullWidth
          required
          maxLength={200}
          value={form.siteName}
          onChange={(event) => update({ siteName: event.target.value })}
        />
      </Field>
      <Field label={text("descriptionLabel")} htmlFor="site-description">
        <Input
          id="site-description"
          fullWidth
          maxLength={1000}
          value={form.siteDescription}
          onChange={(event) => update({ siteDescription: event.target.value })}
        />
      </Field>
    </>
  );
}

function SiteLinkFields({ form, setForm, text }: FieldProps) {
  const update = (patch: Partial<SettingsFormValues>) =>
    setForm((current) => ({ ...current, ...patch }));

  return (
    <>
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
            onChange={(event) => update({ siteUrl: event.target.value })}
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
            onChange={(event) => update({ ogImageUrl: event.target.value })}
          />
        </Field>
      </div>
    </>
  );
}
