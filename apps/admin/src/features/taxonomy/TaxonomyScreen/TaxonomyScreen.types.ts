import type { AdminTranslate } from "@/lib/i18n/messages";
import type { useTranslations } from "@/lib/i18n/use-translations";

export type TagUsageRow = {
  id: string;
  name: string;
  slug: string;
  usedCount: number;
};

export type TaxonomyTranslate = AdminTranslate;

// The "taxonomy" namespace translator used for empty-state copy.
export type TaxonomyTextTranslate = ReturnType<
  typeof useTranslations<"taxonomy">
>;
