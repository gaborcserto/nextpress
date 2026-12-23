"use client";

import { useTranslations } from "@/lib/i18n/use-translations";
import DataListPagination from "@/ui/components/DataList/DataListPagination";
import { AdminPageLayout } from "@/ui/shell";

import { TaxonomyCreateDialog } from "./TaxonomyCreateDialog";
import { TaxonomyDeleteDialogs } from "./TaxonomyDeleteDialogs";
import { TaxonomyEditDialog } from "./TaxonomyEditDialog";
import { TaxonomyListSurface } from "./TaxonomyListSurface";
import { TaxonomyPageActions } from "./TaxonomyPageActions";
import { useTaxonomyScreen } from "./use-taxonomy-screen";

export function TaxonomyAccessDenied() {
  const translate = useTranslations("taxonomy");

  return <div role="alert">{translate("forbidden")}</div>;
}

// Tags and categories share one screen; the type switch in the toolbar picks the list.
export default function TaxonomyScreen() {
  const {
    translate,
    taxonomyText,
    list,
    selection,
    create,
    edit,
    remove,
    reload,
  } = useTaxonomyScreen();

  return (
    <AdminPageLayout
      title={translate("taxonomy.title")}
      description={translate("taxonomy.description")}
      actions={
        <TaxonomyPageActions
          list={list}
          selection={selection}
          remove={remove}
          create={create}
        />
      }
    >
      <TaxonomyListSurface
        list={list}
        selection={selection}
        reload={reload}
        deletingId={remove.deletingId}
        onEdit={edit.startEdit}
        onDelete={remove.askDelete}
        translate={translate}
        taxonomyText={taxonomyText}
      />
      <DataListPagination heading={list.heading} pagination={list.pagination} />
      <TaxonomyCreateDialog
        create={create}
        isCategory={list.isCategory}
        translate={translate}
      />
      <TaxonomyEditDialog
        edit={edit}
        isCategory={list.isCategory}
        translate={translate}
      />
      <TaxonomyDeleteDialogs
        remove={remove}
        isCategory={list.isCategory}
        translate={translate}
      />
    </AdminPageLayout>
  );
}
