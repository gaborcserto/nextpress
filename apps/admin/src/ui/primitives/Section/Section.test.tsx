import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Section from "./Section";

describe("Section", () => {
  it("renders only its header when it has no body content", () => {
    const { container } = render(
      <Section title="Announcement" desc="Site-wide notice">
        {null}
        {false}
      </Section>,
    );

    expect(screen.getByRole("heading", { name: "Announcement" })).toBeVisible();
    expect(container.querySelector("section > div:not(header)")).toBeNull();
  });

  it("renders its body when content is present", () => {
    const { container } = render(
      <Section title="Publishing">
        <p>Listing mode</p>
      </Section>,
    );

    expect(screen.getByText("Listing mode")).toBeVisible();
    expect(container.querySelector("section > div:not(header)")).not.toBeNull();
  });
});
