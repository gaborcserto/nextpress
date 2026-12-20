import { MagazineArchive } from "./MagazineArchive";
import { MagazineHome } from "./MagazineHome";
import { MagazinePage } from "./MagazinePage";
import { MagazinePost } from "./MagazinePost";
import { MagazineSearch } from "./MagazineSearch";
import { MagazineShell } from "./MagazineShell";
import { MagazineTags } from "./MagazineTags";

import type { TemplateViews } from "../types";

export const magazineViews = {
  Shell: MagazineShell,
  Home: MagazineHome,
  Archive: MagazineArchive,
  Search: MagazineSearch,
  Tags: MagazineTags,
  Post: MagazinePost,
  Page: MagazinePage,
} satisfies TemplateViews;
