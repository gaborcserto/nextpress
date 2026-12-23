import Link from "next/link";

import segmentedStyles from "@/ui/primitives/SegmentedControl/SegmentedControl.module.css";

import { taxonomyType } from "./taxonomy-copy";

import type { TaxonomyTranslate } from "./TaxonomyScreen.types";
import type { TaxonomyList } from "./use-taxonomy-list";

const taxonomyTypes = [
  { value: "TAG", label: "taxonomy.tags" },
  { value: "CATEGORY", label: "taxonomy.categories" },
] as const;

type TaxonomyTypeTabsProps = {
  isCategory: boolean;
  values: URLSearchParams;
  segmentsRef: TaxonomyList["segmentsRef"];
  translate: TaxonomyTranslate;
};

// Tags / Categories switch. Each link keeps the other query parameters and resets paging.
export function TaxonomyTypeTabs({
  isCategory,
  values,
  segmentsRef,
  translate,
}: TaxonomyTypeTabsProps) {
  return (
    <nav
      ref={segmentsRef}
      className={segmentedStyles.segmented}
      aria-label={translate("taxonomy.sections")}
    >
      {taxonomyTypes.map(({ value, label }) => {
        const active = taxonomyType(isCategory) === value;
        const params = new URLSearchParams(values);
        params.set("type", value);
        params.delete("page");

        return (
          <Link
            key={value}
            href={`/admin/taxonomy?${params}`}
            aria-current={active ? "page" : undefined}
            className={segmentedStyles.segment}
            scroll={false}
          >
            {translate(label)}
          </Link>
        );
      })}
    </nav>
  );
}
