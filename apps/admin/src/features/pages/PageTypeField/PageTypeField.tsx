import { ContentLayoutSchema, pageLayouts } from "@nextpress/shared/content";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Select } from "@/ui/primitives";

import type { AdminTranslate } from "@/lib/i18n/messages";

import type { PageTypeFieldProps } from "./PageTypeField.types";

const ORDINARY_PAGE_TYPES = [
  { value: pageLayouts.standard, label: "pages.layout.standard" },
  { value: pageLayouts.posts, label: "pages.layout.posts" },
  { value: pageLayouts.gallery, label: "pages.layout.gallery" },
] as const;

// Ordinary pages never offer the Homepage type; only the saved Homepage shows it, and it is edited on its own screen.
const HOMEPAGE_TYPE = {
  value: pageLayouts.home,
  label: "pages.layout.homeDescription",
} as const;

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
}: PageTypeFieldProps) {
  const translate = useTranslations();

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
      options={pageTypeOptions(value, translate)}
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

// Ordinary layouts, plus the Homepage type only when this page already is the Homepage, and a legacy
// layout shown read-only only when the page already uses it.
function pageTypeOptions(value: string, translate: AdminTranslate) {
  const supported = [
    ...ORDINARY_PAGE_TYPES,
    ...(value === pageLayouts.home ? [HOMEPAGE_TYPE] : []),
  ];

  return [
    ...supported.map((option) => ({
      value: option.value,
      label: translate(option.label),
    })),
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
