import type { useTranslations } from "@/lib/i18n/use-translations";

// The "dashboard" namespace translator; the cards use keys relative to that namespace.
export type DashboardText = ReturnType<typeof useTranslations<"dashboard">>;
