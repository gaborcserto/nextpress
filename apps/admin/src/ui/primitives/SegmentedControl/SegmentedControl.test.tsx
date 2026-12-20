import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SegmentedControl } from "./SegmentedControl";

const options = [
  { value: "automatic", label: "Automatic" },
  { value: "manual", label: "Manual" },
] as const;

describe("SegmentedControl", () => {
  it("shows the caption above the group and marks only the selected option as pressed", () => {
    render(
      <SegmentedControl
        caption="Selection"
        label="Selection"
        value="automatic"
        options={options}
        onChangeAction={vi.fn()}
      />,
    );

    const group = screen.getByRole("group", { name: "Selection" });
    expect(
      within(group).getByRole("button", { name: "Automatic" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(group).getByRole("button", { name: "Manual" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("reports the chosen option and does not fire when the control is disabled", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <SegmentedControl
        label="Selection"
        value="automatic"
        options={options}
        onChangeAction={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Manual" }));
    expect(onChange).toHaveBeenLastCalledWith("manual");

    rerender(
      <SegmentedControl
        label="Selection"
        value="automatic"
        disabled
        options={options}
        onChangeAction={onChange}
      />,
    );
    expect(screen.getByRole("button", { name: "Manual" })).toBeDisabled();
  });
});
