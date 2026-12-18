import type {
  BulkContentCommand,
  BulkContentResult,
} from "@nextpress/shared/api-contracts";

import type {
  ContentListQuery,
  ContentPagination,
} from "@/hooks/useContentList";

import type { PublicationState } from "../publication/publication-status";

export type ContentListItem = {
  id: string;
  title: string;
  authorName?: string | null;
  typeLabel?: string;
  slug: string;
  publicPath?: string;
  systemPage?: boolean;
  status: "DRAFT" | "PUBLISHED";
  publishedAt: string | null;
  publicationState: PublicationState;
  createdAt?: string;
  scheduledAt?: string | null;
  updatedAt?: string | null;
  canDelete?: boolean;
  /** Working-copy version required by bulk actions to detect concurrent edits. */
  workingVersion: number;
};

export type ContentListProps = {
  /** Section heading, e.g. "Pages" or "Posts" */
  heading: string;
  /** Link to the "create new" screen */
  createHref: string;
  /** Label for the "create new" button */
  createLabel: string;
  /** Function that returns the edit URL for a given item id */
  editHrefAction: (id: string) => string;

  /** Items to render in the table */
  items: ContentListItem[];

  /** Loading flag while data is being fetched */
  isLoading?: boolean;
  error?: string;
  pagination?: ContentPagination;
  query?: ContentListQuery;
  pageTypes?: Record<string, string>;
  onRetryAction?: () => void;
  /** Id of the item currently being deleted (for loading spinner) */
  deletingId?: string | null;
  /** Optional delete handler. If omitted, the delete button is hidden. */
  onDeleteAction?: (id: string) => Promise<void>;
  /** Applies Bulk Publish, Move to draft or Add tag; resolves with per-item outcomes. */
  onBulkAction?: (command: BulkContentCommand) => Promise<BulkContentResult>;
  /** Creates a draft copy and resolves with its id. If omitted, Duplicate is hidden. */
  onDuplicateAction?: (id: string) => Promise<string>;
  /** Offers Add tag for selected rows; Posts only. */
  supportsTags?: boolean;
};
