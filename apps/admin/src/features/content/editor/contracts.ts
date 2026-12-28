import type { ContentLayout } from "@nextpress/shared/content";
import type { EditorialLabel } from "@nextpress/shared/editorial-label";
import type {
  AdminHomepageSettings,
  HomepageSettings,
} from "@nextpress/shared/homepage-settings";
import type { EditorImage } from "@nextpress/shared/media";
import type { PageDocument } from "@nextpress/shared/page-document";
import type { Descendant } from "slate";

import type { TagValue } from "@/features/taxonomy/tag.types";

export type PageType = ContentLayout;

type PageStatus = "DRAFT" | "PUBLISHED";
export type ListingKind = "POSTS" | "PRODUCTS" | "EVENTS";

export type PageFormValues = {
  pageDocument?: PageDocument | null;
  /** Home page composition; present only for the Home layout. */
  homepageComposition?: HomepageSettings | null;
  homepageReferences?: AdminHomepageSettings["references"] | null;
  cover?: EditorImage | null;
  /** Read-only record metadata for the details block; never saved back. */
  createdAt?: string;
  updatedAt?: string;
  authorName?: string | null;
  gallery?: EditorImage[];
  publishedAt?: string | null;
  type: PageType;
  status: PageStatus;
  slug: string;
  title: string;
  /** The Homepage's search description; other page layouts do not edit it. */
  excerpt?: Descendant[];
  content: Descendant[];
  tags: TagValue[];
  parentId: string | null;
  inHeaderMenu: boolean;
  inFooterMenu: boolean;
  listingKind?: ListingKind | null;
  listingTaxonomyId?: string | null;
  listingTag?: TagValue | null;
  eventStart?: string | null;
  eventEnd?: string | null;
  eventLocation?: string | null;
  registrationUrl?: string | null;
  redirectTo?: string | null;
};

export type PostStatus = "DRAFT" | "PUBLISHED";

export type PostFormValues = {
  pageDocument?: PageDocument | null;
  /** Read-only record metadata for the details block; never saved back. */
  createdAt?: string;
  updatedAt?: string;
  authorName?: string | null;
  status: PostStatus;
  slug: string;
  title: string;
  excerpt: Descendant[];
  /** Optional story label; null when the story has none. */
  editorialLabel?: EditorialLabel | null;
  /** Home page composition; present only for the Home layout. */
  homepageComposition?: HomepageSettings | null;
  homepageReferences?: AdminHomepageSettings["references"] | null;
  content: Descendant[];
  tags: TagValue[];
  /** Post categories; pages have none, so the field is absent there. */
  categories?: TagValue[];
  cover: EditorImage | null;
  publishedAt?: string | null;
};
