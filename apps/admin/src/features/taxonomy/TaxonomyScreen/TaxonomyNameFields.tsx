import { Field, FormGrid12, Input } from "@/ui/primitives";

import type { TaxonomyTranslate } from "./TaxonomyScreen.types";

type TaxonomyNameFieldsProps = {
  idPrefix: string;
  name: string;
  slug: string;
  onNameChange: (name: string) => void;
  // Without a slug handler the slug is derived from the name and shown read-only.
  onSlugChange?: (slug: string) => void;
  translate: TaxonomyTranslate;
};

// The name and slug pair shared by the create and edit dialogs.
export function TaxonomyNameFields({
  idPrefix,
  name,
  slug,
  onNameChange,
  onSlugChange,
  translate,
}: TaxonomyNameFieldsProps) {
  const derived = onSlugChange === undefined;

  return (
    <FormGrid12>
      <Field
        label={translate("general.fields.name")}
        htmlFor={`${idPrefix}-name`}
        span={12}
      >
        <Input
          id={`${idPrefix}-name`}
          autoFocus
          fullWidth
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
          required
        />
      </Field>
      <Field
        label={translate("general.fields.slug")}
        htmlFor={`${idPrefix}-slug`}
        hint={derived ? translate("taxonomy.generatedSlug") : undefined}
        span={12}
      >
        <Input
          id={`${idPrefix}-slug`}
          fullWidth
          value={slug}
          readOnly={derived}
          required={!derived}
          onChange={(event) => onSlugChange?.(event.target.value)}
        />
      </Field>
    </FormGrid12>
  );
}
