"use client";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Field, FormGrid12, Input, Select } from "@/ui/primitives";

import type { ChangeEvent } from "react";

import type { ListingKind } from "@/features/content/editor/contracts";

import type { ListingFieldsProps } from "./ListingFields.types";

/**
 * Listing configuration fields:
 * - which content type to list
 * - optional taxonomy filter
 */
export default function ListingFields({
  listingKind,
  listingTaxonomyId,
  onChangeAction,
}: ListingFieldsProps) {
  const translate = useTranslations();

  const listingKindOptions: readonly { value: ListingKind; label: string }[] = [
    { value: "POSTS", label: translate("general.navigation.posts") },
    { value: "PRODUCTS", label: translate("pages.listingProducts") },
    { value: "EVENTS", label: translate("pages.listingEvents") },
  ];

  const handleListingKindChange = (raw: string | number | "") => {
    if (!raw) {
      onChangeAction("listingKind", null);

      return;
    }

    onChangeAction("listingKind", raw as ListingKind);
  };

  const handleTaxonomyChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    onChangeAction("listingTaxonomyId", raw ? raw : null);
  };

  return (
    <FormGrid12>
      <Field
        label={translate("pages.listingType")}
        htmlFor="listing-kind"
        span={6}
      >
        <Select
          id="listing-kind"
          fullWidth
          value={listingKind ?? ""}
          placeholder={translate("general.selectOption")}
          options={listingKindOptions}
          onChangeAction={handleListingKindChange}
        />
      </Field>

      <Field
        label={translate("pages.taxonomyFilter")}
        htmlFor="listing-taxonomy"
        span={6}
      >
        <Input
          id="listing-taxonomy"
          fullWidth
          placeholder="taxonomyId"
          value={listingTaxonomyId ?? ""}
          onChange={handleTaxonomyChange}
          clearable
        />
      </Field>
    </FormGrid12>
  );
}
