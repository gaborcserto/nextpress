import type { HomepageSettings } from "@nextpress/shared/homepage-settings";

import type { HomepageSources } from "../useHomepageSources";

/** Shared state of the Home page sections: the composition, its pickers and a patch that keeps the rest. */
export type HomepageSectionProps = {
  value: HomepageSettings;
  sources: HomepageSources;
  disabled: boolean;
  patch: (update: Partial<HomepageSettings>) => void;
};
