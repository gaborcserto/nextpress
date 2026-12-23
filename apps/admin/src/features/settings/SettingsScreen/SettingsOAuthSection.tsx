import { ExpandablePanel } from "@/ui/primitives";
import { Badge } from "@/ui/primitives/Badge";

import { SettingsOAuthProvider } from "./SettingsOAuthProvider";

import type {
  SettingsFormValues,
  SettingsScreenState,
  SettingsText,
} from "./SettingsScreen.types";

type SettingsOAuthSectionProps = {
  form: SettingsFormValues;
  setForm: SettingsScreenState["setForm"];
  text: SettingsText;
};

// The sign-in providers, with a summary of how many are enabled.
export function SettingsOAuthSection({
  form,
  setForm,
  text,
}: SettingsOAuthSectionProps) {
  const enabledProviders = form.oauthProviders.filter(
    ({ enabled }) => enabled,
  ).length;

  return (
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
            form.oauthProviders.map((provider, index) => (
              <SettingsOAuthProvider
                key={provider.provider}
                provider={provider}
                index={index}
                setForm={setForm}
                text={text}
              />
            ))
          ) : (
            <p className="text-sm text-(--text-muted)">{text("noProviders")}</p>
          )}
        </div>
      </ExpandablePanel>
    </div>
  );
}
