import { Alert } from "@/ui/primitives";
import { AdminFormDialog } from "@/ui/primitives/AdminDialogHeader/AdminFormDialog";

import { taxonomyCopy } from "./taxonomy-copy";
import { TaxonomyDialogActions } from "./TaxonomyDialogActions";
import { TaxonomyNameFields } from "./TaxonomyNameFields";

import type { TaxonomyTranslate } from "./TaxonomyScreen.types";
import type { useTaxonomyCreate } from "./use-taxonomy-create";

type TaxonomyCreateDialogProps = {
  create: ReturnType<typeof useTaxonomyCreate>;
  isCategory: boolean;
  translate: TaxonomyTranslate;
};

// Creates a tag or category; the slug is derived from the name and shown read-only.
export function TaxonomyCreateDialog({
  create,
  isCategory,
  translate,
}: TaxonomyCreateDialogProps) {
  const createLabel = translate(taxonomyCopy(isCategory).create);

  return (
    <AdminFormDialog
      open={create.open}
      title={createLabel}
      pending={create.creating}
      onClose={create.close}
      className="taxonomy-dialog"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void create.onCreate();
        }}
      >
        <fieldset disabled={create.creating}>
          <TaxonomyNameFields
            idPrefix="tag"
            name={create.name}
            slug={create.slug}
            onNameChange={create.setName}
            translate={translate}
          />
          <Alert status="error" message={create.error} className="mt-3" />
          <TaxonomyDialogActions
            label={createLabel}
            disabled={!create.canCreate}
            loading={create.creating}
            onCancel={create.close}
            translate={translate}
          />
        </fieldset>
      </form>
    </AdminFormDialog>
  );
}
