"use client";

import {
  displayNameSchema,
  MAX_DISPLAY_NAME_LENGTH,
} from "@nextpress/shared/auth-policy";
import { useState, type FormEvent } from "react";

import { authClient } from "@/lib/auth/auth-client";
import { useTranslations } from "@/lib/i18n/use-translations";
import { Alert, Input } from "@/ui/primitives";

export function DisplayNameForm({
  initialName,
  onSavingChangeAction,
  onSavedAction,
}: {
  initialName: string;
  onSavingChangeAction: (saving: boolean) => void;
  onSavedAction?: (name: string) => void;
}) {
  const translate = useTranslations();

  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [invalidName, setInvalidName] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saved, setSaved] = useState(false);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) {
      return;
    }

    setSaveError(false);
    setSaved(false);
    const parsed = displayNameSchema.safeParse(name);

    if (!parsed.success) {
      setInvalidName(true);

      return;
    }

    setSaving(true);
    onSavingChangeAction(true);

    try {
      const { error } = await authClient.updateUser({ name: parsed.data });

      if (error) {
        throw new Error("Profile update rejected");
      }

      setName(parsed.data);
      setSaved(true);
      onSavedAction?.(parsed.data);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
      onSavingChangeAction(false);
    }
  }

  return (
    <form
      id="admin-profile-form"
      className="w-full max-w-sm min-w-0 space-y-4"
      onSubmit={(event) => void saveProfile(event)}
    >
      <Input
        autoComplete="nickname"
        disabled={saving}
        error={invalidName ? translate("profile.invalidName") : undefined}
        label={translate("profile.displayName")}
        maxLength={MAX_DISPLAY_NAME_LENGTH}
        onChange={(event) => {
          setName(event.target.value);
          setInvalidName(false);
          setSaved(false);
        }}
        value={name}
      />
      <Alert
        status="error"
        message={saveError ? translate("profile.saveError") : null}
      />
      <p role="status" className="text-sm text-(--status-success-text)">
        {saved ? translate("profile.saved") : ""}
      </p>
    </form>
  );
}
