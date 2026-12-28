import {
  ProfileUpdateSchema,
  type Profile,
  type ProfileUpdate,
} from "@nextpress/shared/api-contracts";
import { useState, type FormEvent } from "react";

import { jsonFetcher } from "@/lib/api";
import { ROLES, type RoleName } from "@/lib/auth/roles";

import type {
  ProfileAvatar,
  ProfileDraft,
  ProfileFailures,
} from "./UserProfileEditor.types";

type ProfileSaveOptions = {
  initial: Profile;
  profileEndpoint: string;
  roleEndpoint: string | null;
  onSaved: () => void;
};

const noFailures: ProfileFailures = { profile: false, role: false };

function draftFrom(profile: Profile): ProfileDraft {
  return {
    name: profile.name ?? "",
    firstName: profile.firstName ?? "",
    lastName: profile.lastName ?? "",
    website: profile.website ?? "",
    biography: profile.biography ?? "",
    avatar: profile.avatar,
    role: profile.role ?? "SUBSCRIBER",
  };
}

// The changed personal fields, normalized the same way the server stores them. Blank optional text means null.
function profileChanges(draft: ProfileDraft, saved: Profile): ProfileUpdate {
  const changes: Record<string, string | null> = {};

  const compare = (
    key: keyof typeof draft & string,
    current: string,
    stored: string | null,
  ) => {
    const normalized = current.trim();

    if (normalized !== (stored ?? "").trim()) {
      changes[key] = normalized;
    }
  };

  compare("name", draft.name, saved.name);
  compare("firstName", draft.firstName, saved.firstName);
  compare("lastName", draft.lastName, saved.lastName);
  compare("website", draft.website, saved.website);
  compare("biography", draft.biography, saved.biography);

  const avatarId = draft.avatar?.id ?? null;

  if (avatarId !== (saved.avatar?.id ?? null)) {
    changes.avatarMediaId = avatarId;
  }

  return changes as ProfileUpdate;
}

// Each section (personal details and role) is persisted separately. A failure in one never discards
// the other, and the saved baseline moves only for what the server accepted.
export function useProfileSave({
  initial,
  profileEndpoint,
  roleEndpoint,
  onSaved,
}: ProfileSaveOptions) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(() => draftFrom(initial));
  const [saving, setSaving] = useState(false);
  const [failures, setFailures] = useState<ProfileFailures>(noFailures);
  const [outcome, setOutcome] = useState<"idle" | "saved" | "partial">("idle");
  const [invalidField, setInvalidField] = useState<keyof ProfileDraft | null>(
    null,
  );
  const savedRole: RoleName = saved.role ?? "SUBSCRIBER";

  const changes = profileChanges(draft, saved);
  const hasProfileChanges = Object.keys(changes).length > 0;
  const hasRoleChange = roleEndpoint !== null && draft.role !== savedRole;
  const dirty = hasProfileChanges || hasRoleChange;
  const canSave = dirty && !saving;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canSave) {
      return;
    }

    setFailures(noFailures);
    setOutcome("idle");

    if (hasProfileChanges) {
      const parsed = ProfileUpdateSchema.safeParse(changes);

      if (!parsed.success) {
        const field = parsed.error.issues[0]?.path[0];
        setInvalidField(
          field === "name" || field === "website" ? field : "biography",
        );

        return;
      }
    }

    setInvalidField(null);
    setSaving(true);
    const nextFailures: ProfileFailures = { profile: false, role: false };
    let succeeded = 0;

    if (hasProfileChanges) {
      try {
        const updated = await jsonFetcher<Profile>(profileEndpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(changes),
        });
        setSaved(updated);
        setDraft((current) => ({ ...current, avatar: updated.avatar }));
        succeeded += 1;
      } catch {
        nextFailures.profile = true;
      }
    }

    if (hasRoleChange && roleEndpoint) {
      try {
        await jsonFetcher(roleEndpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: draft.role }),
        });
        setSaved((current) => ({ ...current, role: draft.role }));
        succeeded += 1;
      } catch {
        nextFailures.role = true;
      }
    }

    setSaving(false);
    setFailures(nextFailures);
    const anyFailed = nextFailures.profile || nextFailures.role;
    setOutcome(anyFailed ? (succeeded > 0 ? "partial" : "idle") : "saved");

    if (succeeded > 0) {
      onSaved();
    }
  }

  function update<Key extends keyof ProfileDraft>(
    key: Key,
    value: ProfileDraft[Key],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
    setInvalidField(null);
    setOutcome("idle");
  }

  function chooseAvatar(avatar: ProfileAvatar | null) {
    update("avatar", avatar);
  }

  function chooseRole(value: string) {
    const role = ROLES.find((candidate) => candidate === value);

    if (role) {
      update("role", role);
    }
  }

  return {
    draft,
    saved,
    savedRole,
    update,
    chooseAvatar,
    chooseRole,
    changes,
    dirty,
    canSave,
    saving,
    failures,
    outcome,
    invalidField,
    save,
  };
}
