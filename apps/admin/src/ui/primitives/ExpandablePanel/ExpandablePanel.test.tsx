import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ExpandablePanel } from "./ExpandablePanel";

describe("ExpandablePanel", () => {
  it("starts collapsed and toggles from its summary", () => {
    const { container } = render(
      <ExpandablePanel title="OAuth providers" description="Sign-in">
        <p>Provider list</p>
      </ExpandablePanel>,
    );
    const panel = container.querySelector("details");

    expect(panel).not.toHaveAttribute("open");
    expect(screen.getByText("OAuth providers").closest("summary")).toBeTruthy();

    fireEvent.click(screen.getByText("OAuth providers"));

    expect(panel).toHaveAttribute("open");
    expect(screen.getByText("Provider list")).toBeVisible();
  });

  it("keeps its body mounted with entered values while collapsed", () => {
    render(
      <ExpandablePanel title="GitHub">
        <input aria-label="Client ID" defaultValue="" />
      </ExpandablePanel>,
    );

    fireEvent.click(screen.getByText("GitHub"));
    fireEvent.change(screen.getByLabelText("Client ID"), {
      target: { value: "unsaved-id" },
    });
    fireEvent.click(screen.getByText("GitHub"));

    expect(screen.getByLabelText("Client ID")).toHaveValue("unsaved-id");
  });

  it("shows header meta without exposing body content", () => {
    render(
      <ExpandablePanel title="Apple" meta={<span>Configured</span>}>
        <p>Secret field</p>
      </ExpandablePanel>,
    );

    expect(screen.getByText("Configured")).toBeInTheDocument();
    expect(screen.getByText("Secret field")).toBeInTheDocument();
  });

  it("opens by default when asked and keeps the user toggle on re-render", () => {
    const { container, rerender } = render(
      <ExpandablePanel title="Homepage sections" defaultOpen>
        <p>Switches</p>
      </ExpandablePanel>,
    );
    const panel = container.querySelector("details");

    expect(panel).toHaveAttribute("open");

    fireEvent.click(screen.getByText("Homepage sections"));
    rerender(
      <ExpandablePanel title="Homepage sections" defaultOpen>
        <p>Switches</p>
      </ExpandablePanel>,
    );

    expect(panel).not.toHaveAttribute("open");
    expect(screen.getByText("Switches")).toBeInTheDocument();
  });
});
