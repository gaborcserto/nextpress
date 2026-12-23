import { useTranslations } from "@/lib/i18n/use-translations";

import { useTaxonomyCreate } from "./use-taxonomy-create";
import { useTaxonomyDelete } from "./use-taxonomy-delete";
import { useTaxonomyEdit } from "./use-taxonomy-edit";
import { useTaxonomyList } from "./use-taxonomy-list";
import { useTaxonomySelection } from "./use-taxonomy-selection";

// Composes the list with its selection and the create, edit and delete flows. Every
// mutation reloads the same list, so the flows share one reload function.
export function useTaxonomyScreen() {
  const translate = useTranslations();
  const taxonomyText = useTranslations("taxonomy");
  const list = useTaxonomyList(translate);

  const reload = () => void list.mutate();
  const selection = useTaxonomySelection(list.items);
  const create = useTaxonomyCreate({
    isCategory: list.isCategory,
    reload,
    translate,
  });
  const edit = useTaxonomyEdit({
    isCategory: list.isCategory,
    reload,
    translate,
  });
  const remove = useTaxonomyDelete({
    isCategory: list.isCategory,
    reload,
    clearSelection: selection.clear,
    translate,
  });

  return {
    translate,
    taxonomyText,
    list,
    selection,
    create,
    edit,
    remove,
    reload,
  };
}
