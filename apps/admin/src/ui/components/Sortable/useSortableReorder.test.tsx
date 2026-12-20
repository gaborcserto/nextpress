import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SortableDropPlaceholder } from "./Sortable";
import { useSortableReorder } from "./useSortableReorder";

const rowHeight = 40;

/** Flat list target: the row index the dragged item lands at, and where its placeholder shows. */
type Target = { from: number; index: number };

const commit = vi.fn<(id: string, target: Target) => void>();
const keyboardMove = vi.fn<(id: string, direction: -1 | 1) => void>();

function ReorderList({ ids }: { ids: string[] }) {
  const sortable = useSortableReorder<Target>({
    disabled: false,
    order: ids,
    restingTarget: (id) => {
      const from = ids.indexOf(id);

      return from < 0 ? null : { from, index: from };
    },
    projectTarget: ({ id, slotIndex }) => ({
      from: ids.indexOf(id),
      index: Math.min(slotIndex, ids.length - 1),
    }),
    isSameTarget: (current, next) =>
      current.from === next.from && current.index === next.index,
    placeholderIndex: ({ from, index }) => (index < from ? index : index + 1),
    commit: (id, target) => commit(id, target),
    onKeyboardMove: (id, direction) => keyboardMove(id, direction),
  });

  return (
    <ol data-sortable-list>
      {ids.map((id, index) => (
        <li key={id} data-sortable-id={id} data-sortable-depth={0}>
          <button type="button" {...sortable.getHandleProps(id)}>
            Handle {id}
          </button>
          <span>{index}</span>
        </li>
      ))}
      {sortable.placeholderIndex === ids.length && sortable.drag ? (
        <SortableDropPlaceholder height={rowHeight} />
      ) : null}
    </ol>
  );
}

/** jsdom has no layout, so each row gets a fixed box in list order. */
function stubRowGeometry(container: HTMLElement) {
  container
    .querySelectorAll<HTMLElement>("[data-sortable-id]")
    .forEach((row, index) => {
      vi.spyOn(row, "getBoundingClientRect").mockReturnValue({
        top: index * rowHeight,
        bottom: index * rowHeight + rowHeight,
        left: 0,
        right: 300,
        width: 300,
        height: rowHeight,
        x: 0,
        y: index * rowHeight,
        toJSON: () => ({}),
      } as DOMRect);
    });
}

function handle(label: string) {
  return screen.getByRole("button", { name: `Handle ${label}` });
}

describe("useSortableReorder", () => {
  beforeEach(() => {
    commit.mockReset();
    keyboardMove.mockReset();
    HTMLElement.prototype.setPointerCapture = vi.fn();
    window.matchMedia = vi
      .fn()
      .mockReturnValue({ matches: true } as MediaQueryList);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("commits a drag from the first row to below the last row", () => {
    const { container } = render(<ReorderList ids={["a", "b", "c"]} />);

    stubRowGeometry(container);
    fireEvent.pointerDown(handle("a"), { button: 0, clientX: 10, clientY: 5 });
    fireEvent.pointerMove(handle("a"), { clientX: 10, clientY: 500 });
    fireEvent.pointerUp(handle("a"), { clientX: 10, clientY: 500 });

    expect(commit).toHaveBeenCalledWith("a", { from: 0, index: 2 });
  });

  it("commits a drag from the last row to above the first row", () => {
    const { container } = render(<ReorderList ids={["a", "b", "c"]} />);

    stubRowGeometry(container);
    fireEvent.pointerDown(handle("c"), {
      button: 0,
      clientX: 10,
      clientY: 100,
    });
    fireEvent.pointerMove(handle("c"), { clientX: 10, clientY: 0 });
    fireEvent.pointerUp(handle("c"), { clientX: 10, clientY: 0 });

    expect(commit).toHaveBeenCalledWith("c", { from: 2, index: 0 });
  });

  it("drops without committing when Escape cancels the drag", () => {
    const { container } = render(<ReorderList ids={["a", "b", "c"]} />);

    stubRowGeometry(container);
    fireEvent.pointerDown(handle("a"), { button: 0, clientX: 10, clientY: 5 });
    fireEvent.pointerMove(handle("a"), { clientX: 10, clientY: 500 });
    fireEvent.keyDown(handle("a"), { key: "Escape" });
    fireEvent.pointerUp(handle("a"), { clientX: 10, clientY: 500 });

    expect(commit).not.toHaveBeenCalled();
  });

  it("moves a row with the arrow keys on its handle", () => {
    render(<ReorderList ids={["a", "b", "c"]} />);

    const fireKey = fireEvent.keyDown(handle("b"), { key: "ArrowDown" });

    expect(keyboardMove).toHaveBeenCalledWith("b", 1);
    expect(fireKey).toBe(false);

    fireEvent.keyDown(handle("b"), { key: "ArrowUp" });

    expect(keyboardMove).toHaveBeenLastCalledWith("b", -1);
  });

  it("ignores other keys on the handle", () => {
    render(<ReorderList ids={["a", "b"]} />);

    fireEvent.keyDown(handle("a"), { key: "Enter" });

    expect(keyboardMove).not.toHaveBeenCalled();
  });

  it("ignores non-primary buttons", () => {
    const { container } = render(<ReorderList ids={["a", "b"]} />);

    stubRowGeometry(container);
    fireEvent.pointerDown(handle("a"), { button: 2, clientX: 10, clientY: 5 });
    fireEvent.pointerUp(handle("a"), { clientX: 10, clientY: 500 });

    expect(commit).not.toHaveBeenCalled();
  });
});
