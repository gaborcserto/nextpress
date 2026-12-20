"use client";

import { useMemo, useState } from "react";

import { useFormatter } from "@/lib/i18n/use-translations";

import {
  searchCarouselContent,
  searchCategories,
  searchPublishedStories,
} from "./homepage-search";

import type { AdminHomepageSettings } from "@nextpress/shared/homepage-settings";

import type { SelectorOption } from "./HomepageSelector/HomepageSelector";

export type HomepageReferences = AdminHomepageSettings["references"];

/**
 * Option labels and searches for every Home page picker, shared by the main editor and the sidebar.
 * Stories picked from search are remembered here, so their titles stay visible before the page is
 * saved and the references are reloaded.
 */
export function useHomepageSources(references: HomepageReferences) {
  const { date } = useFormatter();
  const [pickedStories, setPickedStories] = useState<
    Record<string, SelectorOption>
  >({});

  const storyLabels = useMemo<SelectorOption[]>(() => {
    const saved = references.posts.map((post) => ({
      id: post.id,
      label: post.title,
      contentType: post.contentType,
      cover: post.cover,
      available: post.available,
    }));
    const savedIds = new Set(saved.map((option) => option.id));

    return [
      ...saved,
      ...Object.values(pickedStories).filter(
        (option) => !savedIds.has(option.id),
      ),
    ];
  }, [references.posts, pickedStories]);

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

  function remember(options: SelectorOption[]) {
    setPickedStories((current) => {
      const next = { ...current };

      for (const option of options) {
        next[option.id] = option;
      }

      return next;
    });
  }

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

export type HomepageSources = ReturnType<typeof useHomepageSources>;
