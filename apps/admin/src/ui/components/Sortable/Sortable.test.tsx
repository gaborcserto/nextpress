import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SortableRemoveButton, SortableRow } from "./Sortable";

const handleProps = {
  id: "sortable-handle-row-1",
  onPointerDown: vi.fn(),
  onPointerMove: vi.fn(),
  onPointerUp: vi.fn(),
  onPointerCancel: vi.fn(),
  onKeyDown: vi.fn(),
};

describe("SortableRow", () => {
  it("removes the item without expanding an expandable row or starting a drag", () => {
    const onRemove = vi.fn();
    const onPointerDown = handleProps.onPointerDown;

    const { container } = render(
      <ul>
        <SortableRow
          id="row-1"
          handleProps={handleProps}
          handleLabel="Drag Row"
          remove={
            <SortableRemoveButton label="Remove item" onRemove={onRemove} />
          }
          expansion={<p>Configuration</p>}
        >
          <span>Row title</span>
        </SortableRow>
      </ul>,
    );

    const details = container.querySelector("details");

    expect(details).not.toBeNull();
    expect(details?.open).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Remove item" }));

    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(details?.open).toBe(false);
    expect(onPointerDown).not.toHaveBeenCalled();
  });

  it("renders a single-row header without a disclosure when there is nothing to configure", () => {
    const { container } = render(
      <ul>
        <SortableRow
          id="row-2"
          handleProps={handleProps}
          handleLabel="Drag Row"
          remove={
            <SortableRemoveButton label="Remove item" onRemove={vi.fn()} />
          }
        >
          <span>Row title</span>
        </SortableRow>
      </ul>,
    );

    expect(container.querySelector("details")).toBeNull();
    expect(container.querySelector("summary")).toBeNull();
    expect(
      container.querySelector("[data-sortable-id='row-2']"),
    ).not.toBeNull();
    expect(screen.getByRole("button", { name: "Remove item" })).toBeTruthy();
  });
});
