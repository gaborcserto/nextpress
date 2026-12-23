import { pageLayouts } from "@nextpress/shared/content";
import { useState } from "react";

import { TruncatedText } from "@/ui/components/TruncatedText/TruncatedText";
import { AdminButton, Input, Select } from "@/ui/primitives";

import {
  childPages,
  lineageLabel,
  parentChoices,
  previewPath,
  type HierarchyPage,
} from "./page-hierarchy";
import { useHierarchySave } from "./use-hierarchy-save";

import type { AdminTranslate } from "@/lib/i18n/messages";

type HierarchyFieldsProps = {
  pendingSlug?: string;
  current: HierarchyPage;
  pages: HierarchyPage[];
  onSaved: (page: HierarchyPage) => void;
  translate: AdminTranslate;
};

// The parent and sibling order of one page, with its resulting path and its children.
export function HierarchyFields({
  pendingSlug,
  current,
  pages,
  onSaved,
  translate,
}: HierarchyFieldsProps) {
  const [parentId, setParentId] = useState(current.parentId ?? "");
  const [order, setOrder] = useState(String(current.siblingOrder));
  const save = useHierarchySave(current, onSaved);
  const path = previewPath(current, parentId, pages, pendingSlug);
  const unchanged =
    parentId === (current.parentId ?? "") &&
    Number(order) === current.siblingOrder;

  return (
    <fieldset className="space-y-3 py-3" disabled={save.busy}>
      <HierarchyParentSelect
        current={current}
        pages={pages}
        value={parentId}
        onChange={setParentId}
        translate={translate}
      />
      <Input
        aria-label={translate("pages.siblingOrder")}
        type="number"
        min={0}
        max={1000000}
        step={1}
        value={order}
        onChange={(event) => setOrder(event.target.value)}
      />
      <div className="flex min-w-0 gap-2">
        <span className="shrink-0">{translate("pages.path")}</span>
        <TruncatedText value={path} className="font-mono" />
      </div>
      <AdminButton
        disabled={!order || !/^\d+$/.test(order) || unchanged}
        onClick={() => void save.save(parentId, order)}
      >
        {translate("pages.saveHierarchy")}
      </AdminButton>
      {save.error && <p role="alert">{translate(save.error)}</p>}
      <p role="status">{save.message ? translate(save.message) : null}</p>
      <HierarchyChildren
        current={current}
        pages={pages}
        translate={translate}
      />
    </fieldset>
  );
}

function HierarchyParentSelect({
  current,
  pages,
  value,
  onChange,
  translate,
}: {
  current: HierarchyPage;
  pages: HierarchyPage[];
  value: string;
  onChange: (id: string) => void;
  translate: AdminTranslate;
}) {
  return (
    <Select
      disabled={current.layout === pageLayouts.home}
      label={translate("pages.parent")}
      value={value}
      onChangeAction={onChange}
      options={[
        { value: "", label: translate("menus.topLevel") },
        ...parentChoices(current, pages).map((entry) => ({
          value: entry.id,
          label: lineageLabel(entry.id, pages),
        })),
      ]}
    />
  );
}

function HierarchyChildren({
  current,
  pages,
  translate,
}: Pick<HierarchyFieldsProps, "current" | "pages" | "translate">) {
  const children = childPages(current, pages);

  return (
    <>
      <h3 className="font-medium">{translate("pages.children")}</h3>
      {children.length ? (
        <ul className="list-disc pl-5">
          {children.map((child) => (
            <li key={child.id}>
              <TruncatedText
                href={`/admin/pages/${child.id}`}
                className="underline"
                value={child.title}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p>{translate("pages.noChildren")}</p>
      )}
    </>
  );
}
