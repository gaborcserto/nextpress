import { displayNameSchema } from "@nextpress/shared/auth-policy";
import { useState, type FormEvent } from "react";

import { authClient } from "@/lib/auth/auth-client";

type DisplayNameSaveOptions = {
  initialName: string;
  onSavingChangeAction: (saving: boolean) => void;
  onSavedAction?: (name: string) => void;
};

export function useDisplayNameSave({
  initialName,
  onSavingChangeAction,
  onSavedAction,
}: DisplayNameSaveOptions) {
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

  function changeName(value: string) {
    setName(value);
    setInvalidName(false);
    setSaved(false);
  }

  return {
    name,
    changeName,
    saving,
    invalidName,
    saveError,
    saved,
    saveProfile,
  };
}
