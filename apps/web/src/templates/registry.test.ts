// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { resolveWebsiteTemplate, websiteTemplates } from "./registry";

describe("website template registry", () => {
  it("offers exactly the Minimal and Magazine templates", () => {
    expect(websiteTemplates.map(({ id }) => id)).toEqual([
      "minimal",
      "magazine",
    ]);
  });

  it("gives every template the full view contract", () => {
    for (const { views } of websiteTemplates) {
      expect(Object.keys(views).sort()).toEqual(
        ["Archive", "Home", "Page", "Post", "Search", "Shell", "Tags"].sort(),
      );
    }
  });

  it("resolves each template identity to its own views", () => {
    const minimal = resolveWebsiteTemplate("minimal");
    const magazine = resolveWebsiteTemplate("magazine");

    expect(minimal.id).toBe("minimal");
    expect(magazine.id).toBe("magazine");
    expect(minimal.views.Home).not.toBe(magazine.views.Home);
  });
});
