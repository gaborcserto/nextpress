import { describe, expect, it } from "vitest";

import { homepagePublicationMessage } from "./homepage-notice";

describe("homepagePublicationMessage", () => {
  it("keeps the plain success message when a publish removed nothing", () => {
    expect(
      homepagePublicationMessage({ removedReferences: 0, baseFellBack: false }),
    ).toBeNull();
    expect(homepagePublicationMessage(null)).toBeNull();
  });

  it("names removed references", () => {
    expect(
      homepagePublicationMessage({ removedReferences: 2, baseFellBack: false }),
    ).toBe("homepage.publication.referencesRemoved");
  });

  it("names a base fallback on its own", () => {
    expect(
      homepagePublicationMessage({ removedReferences: 0, baseFellBack: true }),
    ).toBe("homepage.publication.baseFellBack");
  });

  it("names both when references and the base page were removed", () => {
    expect(
      homepagePublicationMessage({ removedReferences: 1, baseFellBack: true }),
    ).toBe("homepage.publication.referencesAndBaseFellBack");
  });
});
