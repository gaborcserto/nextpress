import { ExpandablePanel, Field, Input, Toggle } from "@/ui/primitives";
import { Badge } from "@/ui/primitives/Badge";

import { providerPresentation, updateProviderAtIndex } from "./settings-form";

import type {
  SettingsFormValues,
  SettingsScreenState,
  SettingsText,
} from "./SettingsScreen.types";

type OAuthProviderValues = SettingsFormValues["oauthProviders"][number];

type SettingsOAuthProviderProps = {
  provider: OAuthProviderValues;
  index: number;
  setForm: SettingsScreenState["setForm"];
  text: SettingsText;
};

// One sign-in provider: its status badges and its fields. The secret is write-only.
export function SettingsOAuthProvider({
  provider,
  index,
  setForm,
  text,
}: SettingsOAuthProviderProps) {
  const { name, icon: ProviderIcon } = providerPresentation[provider.provider];

  return (
    <ExpandablePanel
      variant="nested"
      icon={<ProviderIcon aria-hidden="true" className="size-4 shrink-0" />}
      title={name}
      meta={<ProviderStatusBadges provider={provider} text={text} />}
    >
      <fieldset className="admin-provider-fields">
        <ProviderFields
          provider={provider}
          index={index}
          setForm={setForm}
          text={text}
        />
      </fieldset>
    </ExpandablePanel>
  );
}

function ProviderStatusBadges({
  provider,
  text,
}: Pick<SettingsOAuthProviderProps, "provider" | "text">) {
  const configured = provider.hasClientId && provider.hasClientSecret;

  return (
    <>
      <Badge className={configured ? undefined : "admin-badge-muted"}>
        {configured ? text("configured") : text("credentialsRequired")}
      </Badge>
      <Badge className={provider.enabled ? undefined : "admin-badge-muted"}>
        {provider.enabled ? text("enabled") : text("disabled")}
      </Badge>
    </>
  );
}

function ProviderFields({
  provider,
  index,
  setForm,
  text,
}: SettingsOAuthProviderProps) {
  return (
    <>
      <Toggle
        aria-label={`${text("enableProvider")} ${provider.provider}`}
        checked={provider.enabled}
        onChangeAction={(enabled) =>
          setForm((current) =>
            updateProviderAtIndex(current, index, { enabled }),
          )
        }
        inlineLabel={text("allowSignIn")}
      />
      <Input
        label={`${provider.provider} ${text("clientId")}`}
        fullWidth
        maxLength={2000}
        value={provider.clientId}
        placeholder={provider.hasClientId ? text("configuredValue") : ""}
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
    </>
  );
}
