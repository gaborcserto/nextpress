import {
  FaApple,
  FaDiscord,
  FaFacebook,
  FaGithub,
  FaGoogle,
  FaTwitter,
} from "react-icons/fa";

import type { OAuthProviderName } from "@/lib/auth/oauth-providers";

import type {
  ProviderCredentialUpdates,
  SettingsFormValues,
} from "./SettingsScreen.types";

export const providerPresentation = {
  apple: { name: "Apple", icon: FaApple },
  discord: { name: "Discord", icon: FaDiscord },
  facebook: { name: "Facebook", icon: FaFacebook },
  github: { name: "GitHub", icon: FaGithub },
  google: { name: "Google", icon: FaGoogle },
  twitter: { name: "Twitter", icon: FaTwitter },
} satisfies Record<OAuthProviderName, { name: string; icon: typeof FaApple }>;

/** Section ids that older links and bookmarks still use; each now names a panel on the single page. */
export const legacySectionAnchors = new Set([
  "settings-general",
  "settings-publishing",
  "settings-authentication",
  "settings-appearance",
]);

export function updateProviderAtIndex(
  previous: SettingsFormValues,
  index: number,
  patch: Partial<SettingsFormValues["oauthProviders"][number]>,
): SettingsFormValues {
  const oauthProviders = [...previous.oauthProviders];
  oauthProviders[index] = { ...oauthProviders[index], ...patch };

  return { ...previous, oauthProviders };
}

// Client secrets are never part of the form state; they are read from the DOM at submit time.
export function readCredentialUpdates(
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
export function revealCollapsedAncestors(element: HTMLElement) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) {
      node.open = true;
    }
  }
}
