import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EditorialLabel } from "./EditorialLabel";

describe("EditorialLabel", () => {
  it("renders nothing for a story without a label", () => {
    const { container } = render(<EditorialLabel label={null} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("names each label with its translated text", () => {
    render(<EditorialLabel label="ANALYSIS" />);

    expect(screen.getByText("Analysis")).toBeInTheDocument();
  });
});
