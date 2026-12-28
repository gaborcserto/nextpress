import { Input, Section } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { ProfileDraft } from "./UserProfileEditor.types";

type PersonalInformationProps = {
  draft: ProfileDraft;
  email: string | null;
  disabled: boolean;
  invalidField: keyof ProfileDraft | null;
  onChange: <Key extends keyof ProfileDraft>(
    key: Key,
    value: ProfileDraft[Key],
  ) => void;
  translate: AdminTranslate;
};

// Labels sit above each control. First and last name share a row on desktop; email is shown but cannot change.
export function PersonalInformation({
  draft,
  email,
  disabled,
  invalidField,
  onChange,
  translate,
}: PersonalInformationProps) {
  return (
    <Section
      title={translate("profile.personalInfo")}
      className="shadow-(--shadow-rail) [&>header]:bg-(--surface-toolbar)"
    >
      <div className="grid gap-4">
        <Input
          fullWidth
          autoComplete="nickname"
          disabled={disabled}
          error={
            invalidField === "name"
              ? translate("profile.invalidName")
              : undefined
          }
          label={translate("profile.displayName")}
          maxLength={200}
          onChange={(event) => onChange("name", event.target.value)}
          value={draft.name}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            fullWidth
            autoComplete="given-name"
            disabled={disabled}
            error={
              invalidField === "firstName"
                ? translate("profile.fieldTooLong")
                : undefined
            }
            label={translate("profile.firstName")}
            maxLength={100}
            onChange={(event) => onChange("firstName", event.target.value)}
            value={draft.firstName}
          />
          <Input
            fullWidth
            autoComplete="family-name"
            disabled={disabled}
            error={
              invalidField === "lastName"
                ? translate("profile.fieldTooLong")
                : undefined
            }
            label={translate("profile.lastName")}
            maxLength={100}
            onChange={(event) => onChange("lastName", event.target.value)}
            value={draft.lastName}
          />
        </div>
        <Input
          fullWidth
          hint={translate("profile.emailReadOnlyHint")}
          label={translate("profile.emailReadOnly")}
          readOnly
          value={email ?? ""}
          aria-readonly="true"
        />
        <Input
          fullWidth
          autoComplete="url"
          disabled={disabled}
          error={
            invalidField === "website"
              ? translate("profile.invalidWebsite")
              : undefined
          }
          inputMode="url"
          label={translate("profile.website")}
          maxLength={2048}
          onChange={(event) => onChange("website", event.target.value)}
          placeholder="https://"
          value={draft.website}
        />
        <label className="grid gap-1 text-sm">
          <span className="font-medium">{translate("profile.biography")}</span>
          <textarea
            aria-invalid={invalidField === "biography" || undefined}
            className="textarea w-full"
            disabled={disabled}
            maxLength={2000}
            onChange={(event) => onChange("biography", event.target.value)}
            rows={5}
            value={draft.biography}
          />
          <span className="text-xs text-(--text-muted)">
            {translate("profile.biographyHint")}
          </span>
        </label>
      </div>
    </Section>
  );
}
