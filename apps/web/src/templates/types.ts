import type {
  MagazineSettings,
  MinimalSettings,
  WebsiteTemplateId,
} from "@nextpress/shared";
import type {
  PublicMenuItem,
  PublicSearchQuerySchema,
  PublicSearchResultSchema,
} from "@nextpress/shared/api-contracts";
import type { ComponentType, ReactNode } from "react";
import type { z } from "zod";

import type {
  PublicAnnouncement,
  PublicCategoryBatch,
  PublicContent,
  PublicHomepage,
  PublicTagBatch,
  PublicPostSummary,
} from "@/lib/content/public-content.server";

/** The active template's settings; each template reads only the fields it supports. */
export type { WebsiteTemplateId };

export type TemplateSettings = MinimalSettings | MagazineSettings;

type PublicMenus = Record<"header" | "footer" | "sidebar", PublicMenuItem[]>;

export type ShellProps = {
  children: ReactNode;
  siteName: string;
  menus?: PublicMenus;
  announcement?: PublicAnnouncement | null;
  /**
   * Localized label of the footer RSS icon, resolved on the server. Null hides the icon, which the
   * shell does unless the feed is enabled and the footer option is on.
   */
  rssFooterLabel?: string | null;
};

export type HomeProps = {
  children?: ReactNode;
  siteName: string;
  siteDescription: string;
  /** Editorial sections resolved on the server; templates render only the sections they support. */
  homepage: PublicHomepage;
  tagBatch?: PublicTagBatch;
  categoryBatch?: PublicCategoryBatch;
  settings: TemplateSettings;
  sidebarMenu?: PublicMenuItem[];
};

export type PreviewArchiveNavigation = {
  changePage: (page: number) => void;
  loadPage: (
    page: number,
  ) => Promise<{ posts: PublicPostSummary[]; hasMore: boolean } | null>;
};

export type ArchiveProps = {
  title?: string;
  /** Archive type label (Category, Tag) and the bare taxonomy name, for templates that set them apart. */
  kicker?: string;
  name?: string;
  basePath?: string;
  pageSlug?: string;
  children?: ReactNode;
  posts: PublicPostSummary[];
  page: number;
  hasMore: boolean;
  /** Exact number of published stories matching the archive; undefined when unavailable. */
  total?: number;
  postsPerPage: number;
  listingMode: "PAGINATION" | "LOAD_MORE";
  previewNavigation?: PreviewArchiveNavigation;
};

export type TagIndexProps = PublicTagBatch & {
  page: number;
  tagsPerPage: number;
};

export type DetailProps = { content: PublicContent; children?: ReactNode };
/** The stories immediately before (newer) and after (older) a post in list order. */
type PostNeighbours = {
  newer: { slug: string; title: string } | null;
  older: { slug: string; title: string } | null;
};

export type PostProps = DetailProps & {
  additionalPosts?: PublicPostSummary[];
  neighbours?: PostNeighbours;
};

export type SearchProps = {
  query: z.infer<typeof PublicSearchQuerySchema>;
  data: z.infer<typeof PublicSearchResultSchema>;
};

/** Views share one contract, so routes and live preview render either template the same way. */
export type TemplateViews = {
  Shell: ComponentType<ShellProps>;
  Home: ComponentType<HomeProps>;
  Archive: ComponentType<ArchiveProps>;
  Search: ComponentType<SearchProps>;
  Tags: ComponentType<TagIndexProps>;
  Post: ComponentType<PostProps>;
  Page: ComponentType<DetailProps>;
};

export type WebsiteTemplate = {
  id: WebsiteTemplateId;
  views: TemplateViews;
};
