import { ApiRequestError } from "@/lib/api/client";
import { AdminButton, Alert } from "@/ui/primitives";

import { taxonomyCopy } from "./taxonomy-copy";

import type { TaxonomyTranslate } from "./TaxonomyScreen.types";
import type { TaxonomyList } from "./use-taxonomy-list";

type TaxonomyLoadErrorProps = {
  list: TaxonomyList;
  reload: () => void;
  translate: TaxonomyTranslate;
};

// A failed list load offers a retry; authorization failures get their own message.
export function TaxonomyLoadError({
  list,
  reload,
  translate,
}: TaxonomyLoadErrorProps) {
  const { loadError, loading } = list;
  const denied =
    loadError instanceof ApiRequestError &&
    (loadError.status === 401 || loadError.status === 403);

  return (
    <div className="grid justify-items-start gap-3">
      <Alert
        status="error"
        message={
          denied
            ? translate("taxonomy.admissionRequired")
            : translate(taxonomyCopy(list.isCategory).loadError)
        }
      />
      <AdminButton onClick={reload} disabled={loading}>
        {translate("general.actions.retry")}
      </AdminButton>
    </div>
  );
}
