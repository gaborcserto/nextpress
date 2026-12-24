import { describe } from "vitest";

import { registerBrowserPublication } from "./private-draft-http.browser-publication.cases";
import { registerHistory } from "./private-draft-http.history.cases";
import { registerPanelLayout } from "./private-draft-http.panel-layout.cases";
import { registerPreview } from "./private-draft-http.preview.cases";
import { registerPublication } from "./private-draft-http.publication.cases";
import { registerRecovery } from "./private-draft-http.recovery.cases";
import {
  appUrl,
  ownerUrl,
  usePrivateDraftRehearsal,
} from "./private-draft-rehearsal-fixtures";

describe.skipIf(!ownerUrl || !appUrl)(
  "Non-owner private draft rehearsal",
  () => {
    usePrivateDraftRehearsal();

    registerHistory();
    registerPublication();
    registerPreview();
    registerRecovery();
    registerBrowserPublication();
    registerPanelLayout();
  },
);
