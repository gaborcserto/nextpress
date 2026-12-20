import { MinimalArchive } from "./MinimalArchive";
import { MinimalHome } from "./MinimalHome";
import { MinimalPage } from "./MinimalPage";
import { MinimalPost } from "./MinimalPost";
import { MinimalSearch } from "./MinimalSearch";
import { MinimalShell } from "./MinimalShell";
import { MinimalTags } from "./MinimalTags";

import type { TemplateViews } from "../types";

export const minimalViews = {
  Shell: MinimalShell,
  Home: MinimalHome,
  Archive: MinimalArchive,
  Search: MinimalSearch,
  Tags: MinimalTags,
  Post: MinimalPost,
  Page: MinimalPage,
} satisfies TemplateViews;
