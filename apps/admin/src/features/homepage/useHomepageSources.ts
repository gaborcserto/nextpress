import { useMemo, useState } from "react";

import { useFormatter, useTranslations } from "@/lib/i18n/use-translations";

import {
  searchCarouselContent,
  searchCategories,
  searchPublishedStories,
} from "./homepage-search";

import type { AdminHomepageSettings } from "@nextpress/shared/homepage-settings";

import type { SelectorOption } from "./HomepageSelector/selector-model";

export type HomepageReferences = AdminHomepageSettings["references"];

/**
 * Option labels and searches for every Home page picker, shared by the main editor and the sidebar.
 * Stories picked from search are remembered here, so their titles stay visible before the page is
 * saved and the references are reloaded.
 */
export function useHomepageSources(references: HomepageReferences) {
  const { date } = useFormatter();
  const translate = useTranslations();
  const { pickedStories, remember } = usePickedStories();

  const storyLabels = useMemo<SelectorOption[]>(
    () =>
      withPickedStories(
        references.posts.map((post) =>
          savedStoryOption(post, translate("homepage.unavailableStory")),
        ),
        pickedStories,
      ),
    [references.posts, pickedStories, translate],
  );

  const categoryLabels = useMemo<SelectorOption[]>(
    () =>
      references.categories.map((category) => ({
        id: category.id,
        label: category.name,
      })),
    [references.categories],
  );

  // Featured stories and the ticker accept posts only, so a page is shown there as unavailable.
  const postLabels = storyLabels.filter(
    ({ contentType }) =>
      contentType !== "STANDARD" && contentType !== "GALLERY",
  );

  async function storySearch(query: string, signal: AbortSignal) {
    const options = await searchPublishedStories(query, signal, (day) =>
      date(day, { dateStyle: "medium" }),
    );

    remember(options);

    return options;
  }

  async function contentSearch(query: string, signal: AbortSignal) {
    const options = await searchCarouselContent(query, signal, (day) =>
      date(day, { dateStyle: "medium" }),
    );

    remember(options);

    return options;
  }

  return {
    storyLabels,
    postLabels,
    categoryLabels,
    storySearch,
    contentSearch,
    categorySearch: searchCategories,
  };
}

/** Stories picked from search, kept so their titles stay visible before the page is saved. */
function usePickedStories() {
  const [pickedStories, setPickedStories] = useState<
    Record<string, SelectorOption>
  >({});

  function remember(options: SelectorOption[]) {
    setPickedStories((current) => {
      const next = { ...current };

      for (const option of options) {
        next[option.id] = option;
      }

      return next;
    });
  }

  return { pickedStories, remember };
}

export type HomepageSources = ReturnType<typeof useHomepageSources>;

function savedStoryOption(
  post: HomepageReferences["posts"][number],
  unavailableLabel: string,
): SelectorOption {
  return {
    id: post.id,
    // A reference the viewer may not see arrives without a title.
    label: post.title || unavailableLabel,
    contentType: post.contentType,
    cover: post.cover,
    available: post.available,
  };
}

/** Saved stories first, then any picked from search that the saved references do not yet include. */
function withPickedStories(
  saved: SelectorOption[],
  picked: Record<string, SelectorOption>,
): SelectorOption[] {
  const savedIds = new Set(saved.map((option) => option.id));

  return [
    ...saved,
    ...Object.values(picked).filter((option) => !savedIds.has(option.id)),
  ];
}
