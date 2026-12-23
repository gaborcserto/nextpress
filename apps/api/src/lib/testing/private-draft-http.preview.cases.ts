import { describe, it } from "vitest";

import { renderHomePreview } from "./private-draft-http.preview-home.cases";
import {
  renderPresetPreview,
  type PresetPreviewCase,
} from "./private-draft-http.preview-presets.cases";
import { withoutExistingHomepage } from "./private-draft-rehearsal-fixtures";

const presetCases: PresetPreviewCase[] = (
  ["minimal", "magazine"] as const
).flatMap((preset) =>
  (["STANDARD", "HOME", "POSTS", "GALLERY"] as const).map((layout) => ({
    preset,
    layout,
  })),
);

export function registerPreview() {
  describe("Private draft browser previews", () => {
    it("renders private HOME preview content and its authorized thumbnail", async () => {
      await withoutExistingHomepage(renderHomePreview);
    }, 60000);

    it.each(presetCases)(
      "renders $preset $layout private preview",
      async (input) => {
        await renderPresetPreview(input);
      },
      180000,
    );
  });
}
