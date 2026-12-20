import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ToggleRow } from "./ToggleRow";

describe("ToggleRow", () => {
  it("names the switch by its label and reports the new state when the label is clicked", () => {
    const onChange = vi.fn();
    render(
      <ToggleRow
        id="row-switch"
        label="Show featured stories"
        checked={false}
        onChangeAction={onChange}
      />,
    );

    const toggle = screen.getByRole("checkbox", {
      name: "Show featured stories",
    });
    expect(toggle).not.toBeChecked();

    fireEvent.click(screen.getByText("Show featured stories"));
    expect(onChange).toHaveBeenCalledWith(true, expect.anything());
  });

  it("renders dependent settings below the row only when the caller provides them", () => {
    const { rerender } = render(
      <ToggleRow
        id="row-latest"
        label="Latest stories"
        checked
        onChangeAction={vi.fn()}
      />,
    );
    expect(screen.queryByText("Number of stories")).not.toBeInTheDocument();

    rerender(
      <ToggleRow
        id="row-latest"
        label="Latest stories"
        checked
        onChangeAction={vi.fn()}
      >
        <span>Number of stories</span>
      </ToggleRow>,
    );
    expect(screen.getByText("Number of stories")).toBeInTheDocument();
  });
});
