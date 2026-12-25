import {
  SiteDateTimeSchema,
  type SiteDateTime,
} from "@nextpress/shared/site-date-time";
import { useRouter } from "next/navigation";

import { showToast } from "@/ui/utils";

import {
  readCredentialUpdates,
  revealCollapsedAncestors,
} from "./settings-form";

import type { FormEvent, RefObject } from "react";

import type {
  ProviderCredentialUpdates,
  SettingsFormValues,
  SettingsText,
  SettingsScreenState,
} from "./SettingsScreen.types";
import type { SettingsDirtyState } from "./use-settings-dirty";
import type { AnnouncementState } from "./useAnnouncementSettings";
import type { DiscoveryState } from "./useDiscoverySettings";

// The first mounted input that fails native validation, including inputs in collapsed panels.
function findInvalidInput(form: HTMLFormElement) {
  return Array.from(form.elements).find(
    (control) =>
      control instanceof HTMLInputElement &&
      control.willValidate &&
      !control.validity.valid,
  );
}

// Clears the typed secret fields that were just saved, keeping any newer edit.
function clearSubmittedSecrets(
  form: HTMLFormElement,
  credentials: ProviderCredentialUpdates,
) {
  for (const [provider, submitted] of Object.entries(credentials)) {
    const input = form.elements.namedItem(`clientSecret:${provider}`);

    if (
      input instanceof HTMLInputElement &&
      input.value === submitted.clientSecret
    ) {
      input.value = "";
    }
  }
}

type SubmitOptions = {
  formRef: RefObject<HTMLFormElement | null>;
  form: SettingsFormValues;
  dateTime: SiteDateTime;
  saving: boolean;
  save: SettingsScreenState["save"];
  dirty: SettingsDirtyState;
  announcement: AnnouncementState;
  discovery: DiscoveryState;
  text: SettingsText;
};

// Saves the main form, the credentials, the appearance, the announcement and the discovery settings in
// that order. The first failing step stops the sequence, so a partially saved page keeps its unsaved markers.
export function useSettingsSubmit({
  formRef,
  form,
  dateTime,
  saving,
  save,
  dirty,
  announcement,
  discovery,
  text,
}: SubmitOptions) {
  const router = useRouter();
  const providers = form.oauthProviders.map(({ provider }) => provider);

  return async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = formRef.current;

    if (!formElement || saving) {
      return;
    }

    if (!SiteDateTimeSchema.safeParse(dateTime).success) {
      document.getElementById("site-time-zone")?.focus();

      return;
    }

    // Every mounted control takes part in the save, including values inside collapsed panels.
    const invalidInput = findInvalidInput(formElement);

    if (invalidInput instanceof HTMLInputElement) {
      revealCollapsedAncestors(invalidInput);
      invalidInput.reportValidity();

      return;
    }

    const credentials = readCredentialUpdates(formElement, providers);

    if (!(await save(credentials, dirty.appearance ?? undefined))) {
      return;
    }

    clearSubmittedSecrets(formElement, credentials);
    dirty.setCredentialsDirty(
      Object.keys(readCredentialUpdates(formElement, providers)).length > 0,
    );
    dirty.setAppearanceDirty(false);

    if (!(await announcement.save())) {
      return;
    }

    if (!(await discovery.save())) {
      return;
    }

    router.refresh();
    showToast(text("saved"), "success");
  };
}
