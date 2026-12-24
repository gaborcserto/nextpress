import { HOMEPAGE_LIMITS } from "@nextpress/shared/homepage-settings";
import useSWR from "swr";
import { z } from "zod";

import { jsonFetcher } from "@/lib/api";
import { useTranslations } from "@/lib/i18n/use-translations";
import {
  Alert,
  Input,
  SegmentedControl,
  Section,
  Select,
  ToggleRow,
} from "@/ui/primitives";

import styles from "./HomepageBaseCard.module.css";
import { clamp } from "../HomepageCompositionFields/homepage-composition";

import type { AdminHomepageSettings } from "@nextpress/shared/homepage-settings";

import type { HomepageSectionProps } from "../HomepageCompositionFields/homepage-section-props";

const PublishedPagesSchema = z.object({
  items: z.array(z.object({ id: z.string(), title: z.string() })),
});

// Published standard pages only: the Homepage base is never a gallery, a Posts list or the Homepage.
const publishedPagesKey =
  "/api/pages?pageType=standard&status=PUBLISHED&limit=100";

async function fetchPublishedPages(url: string) {
  return PublishedPagesSchema.parse(await jsonFetcher<unknown>(url));
}

/**
 * The base content under the optional sections: the latest stories, or the body of one published
 * standard page. Choosing a page never changes its URL; the public site redirects that URL here.
 */
export function HomepageBaseCard({
  value,
  basePage,
  patch,
  disabled = false,
}: Omit<HomepageSectionProps, "sources" | "disabled"> & {
  basePage: AdminHomepageSettings["references"]["basePage"];
  disabled?: boolean;
}) {
  const translate = useTranslations();
  const { base } = value;
  const { data } = useSWR(publishedPagesKey, fetchPublishedPages);
  const pageChoices = pageOptionsFor(data?.items ?? [], basePage);
  // A page can only be selected when a published one exists; the segment says so instead of doing nothing.
  const pageAvailable = pageChoices.some((option) => !option.disabled);
  const pageUnavailable = !pageAvailable && base.mode !== "page";
  const selectedUnavailable =
    base.mode === "page" && basePage !== null && !basePage.available;

  const setMode = (mode: "latest" | "page") => {
    if (mode === "latest") {
      patch({ base: { ...base, mode, pageId: null } });

      return;
    }

    const firstPage = pageChoices.find((option) => !option.disabled);

    if (firstPage) {
      patch({ base: { ...base, mode, pageId: String(firstPage.value) } });
    }
  };

  return (
    <Section
      title={translate("homepage.base.title")}
      desc={translate("homepage.base.hint")}
    >
      <div className="grid min-w-0 gap-4">
        <SegmentedControl
          label={translate("homepage.base.title")}
          caption={translate("homepage.base.source")}
          value={base.mode}
          disabled={disabled}
          options={[
            { value: "latest", label: translate("homepage.base.latest") },
            {
              value: "page",
              label: translate("homepage.base.page"),
              disabled: pageUnavailable,
            },
          ]}
          onChangeAction={(next) => setMode(next as "latest" | "page")}
        />
        {base.mode === "latest" ? (
          <div className="grid min-w-0 gap-3">
            <div className="w-32 max-w-full">
              <Input
                id="homepage-base-latest-limit"
                label={translate("homepage.latest.limit")}
                type="number"
                fullWidth
                min={HOMEPAGE_LIMITS.latestStories.min}
                max={HOMEPAGE_LIMITS.latestStories.max}
                value={base.latest.limit}
                disabled={disabled}
                onChange={(event) =>
                  patch({
                    base: {
                      ...base,
                      latest: {
                        ...base.latest,
                        limit: clamp(
                          Number(event.target.value),
                          HOMEPAGE_LIMITS.latestStories,
                        ),
                      },
                    },
                  })
                }
              />
            </div>
            <ToggleRow
              className={styles.toggleRow}
              id="homepage-base-exclude-displayed"
              label={translate("homepage.latest.excludeDisplayed")}
              checked={base.latest.excludeDisplayed}
              disabled={disabled}
              onChangeAction={(checked) =>
                patch({
                  base: {
                    ...base,
                    latest: { ...base.latest, excludeDisplayed: checked },
                  },
                })
              }
            />
          </div>
        ) : (
          <Select
            id="homepage-base-page"
            label={translate("homepage.base.pageLabel")}
            fullWidth
            value={base.pageId ?? ""}
            disabled={disabled}
            placeholder={translate("homepage.base.pagePlaceholder")}
            options={pageChoices}
            onChangeAction={(pageId) =>
              patch({ base: { ...base, pageId: pageId || null } })
            }
          />
        )}
        {pageUnavailable && (
          <p className="text-sm text-(--text-muted)">
            {translate("homepage.base.noPages")}
          </p>
        )}
        {selectedUnavailable && (
          <Alert
            status="warning"
            message={translate("homepage.base.unavailable")}
          />
        )}
      </div>
    </Section>
  );
}

// The published pages to choose from, plus the current selection when it is no longer published, so
// the editor can show it as unavailable rather than silently dropping it.
function pageOptionsFor(
  pages: { id: string; title: string }[],
  current: AdminHomepageSettings["references"]["basePage"],
) {
  const options: { value: string; label: string; disabled?: boolean }[] =
    pages.map((page) => ({ value: page.id, label: page.title }));

  if (current && !options.some((option) => option.value === current.id)) {
    options.unshift({
      value: current.id,
      label: current.title,
      disabled: !current.available,
    });
  }

  return options;
}
