import { MagazineArchive } from "./magazine/MagazineArchive";
import { MagazineHome } from "./magazine/MagazineHome";
import { MagazinePage } from "./magazine/MagazinePage";
import { MagazinePost } from "./magazine/MagazinePost";
import { MinimalArchive } from "./minimal/MinimalArchive";
import { MinimalHome } from "./minimal/MinimalHome";
import { MinimalPage } from "./minimal/MinimalPage";
import { MinimalPost } from "./minimal/MinimalPost";

import type { WebsiteTemplateId } from "@nextpress/shared";

import type { TemplateViews } from "./types";

/**
 * Client-safe views for the live preview, which renders editorial state without a server
 * round trip. Server routes use registry.ts, which adds the shells and the server-only views.
 */
export const previewViews: Record<
  WebsiteTemplateId,
  Pick<TemplateViews, "Archive" | "Home" | "Page" | "Post">
> = {
  minimal: {
    Archive: MinimalArchive,
    Home: MinimalHome,
    Page: MinimalPage,
    Post: MinimalPost,
  },
  magazine: {
    Archive: MagazineArchive,
    Home: MagazineHome,
    Page: MagazinePage,
    Post: MagazinePost,
  },
};
