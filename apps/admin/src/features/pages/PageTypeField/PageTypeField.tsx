import { ContentLayoutSchema, pageLayouts } from "@nextpress/shared/content";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Select } from "@/ui/primitives";

import { useHomepageSelection, type Homepage } from "./use-homepage-selection";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { PageTypeFieldProps } from "./PageTypeField.types";

const SUPPORTED_PAGE_TYPES = [
  { value: pageLayouts.standard, label: "pages.layout.standard" },
  { value: pageLayouts.home, label: "pages.layout.homeDescription" },
  { value: pageLayouts.posts, label: "pages.layout.posts" },
  { value: pageLayouts.gallery, label: "pages.layout.gallery" },
] as const;

const LEGACY_PAGE_TYPES = [
  { value: "HOMEPAGE", label: "pages.layout.legacyHomepage" },
  { value: "LISTING", label: "pages.layout.legacyListing" },
  { value: "CONTACT", label: "pages.layout.legacyContact" },
  { value: "LANDING", label: "pages.layout.legacyLanding" },
  { value: "REDIRECT", label: "pages.layout.legacyRedirect" },
  { value: "DOWNLOAD", label: "pages.layout.legacyDownload" },
  { value: "CATEGORY_PAGE", label: "pages.layout.legacyCategory" },
  { value: "EVENT_PAGE", label: "pages.layout.legacyEvent" },
] as const;

/**
 * Simple select field for choosing the page type.
 */
export default function PageTypeField({
  id,
  disabled,
  value,
  onChange,
  pageId,
}: PageTypeFieldProps) {
  const translate = useTranslations();
  const homepage = useHomepageSelection();
  // Only one page can be the homepage; another page holding that role blocks the option.
  const homepageTakenBy =
    homepage?.id && homepage.id !== pageId ? homepage : null;

  return (
    <Select
      id={id}
      disabled={disabled}
      fullWidth
      value={value}
      hint={
        value === pageLayouts.home
          ? translate("pages.homepageHint")
          : translate("pages.templateHint")
      }
      options={pageTypeOptions(value, homepageTakenBy, translate)}
      placeholder={translate("pages.selectType")}
      onChangeAction={(next) => {
        const parsed = ContentLayoutSchema.safeParse(next);

        if (parsed.success) {
          onChange(parsed.data);
        }
      }}
    />
  );
}

// Supported layouts, the homepage disabled while another page holds it, and a legacy layout
// shown read-only only when the page already uses it.
function pageTypeOptions(
  value: string,
  homepageTakenBy: Homepage | null,
  translate: AdminTranslate,
) {
  return [
    ...SUPPORTED_PAGE_TYPES.map((option) => {
      if (option.value !== pageLayouts.home) {
        return { ...option, label: translate(option.label) };
      }

      if (!homepageTakenBy) {
        return { value: option.value, label: translate(option.label) };
      }

      return {
        value: option.value,
        disabled: true,
        label: translate("pages.layout.homeTakenBy", {
          layout: translate("pages.layout.homeLabel"),
          page: homepageTakenBy.title ?? translate("pages.layout.homeLabel"),
        }),
      };
    }),
    ...LEGACY_PAGE_TYPES.filter((option) => option.value === value).map(
      (option) => ({
        value: option.value,
        label: translate("pages.layout.legacy", {
          layout: translate(option.label),
        }),
        disabled: true,
      }),
    ),
  ];
}
