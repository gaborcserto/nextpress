import { fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { MediaModal } from "./MediaModal";

function ControlledModal({ dismissible }: { dismissible?: boolean }) {
  const [open, setOpen] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open viewer
      </button>
      <MediaModal
        open={open}
        onClose={() => setOpen(false)}
        dismissible={dismissible}
        initialFocusRef={confirmRef}
        aria-label="Viewer"
      >
        <button type="button">First control</button>
        <button ref={confirmRef} type="button">
          Preferred control
        </button>
      </MediaModal>
    </>
  );
}

function openViewer() {
  const opener = screen.getByRole("button", { name: "Open viewer" });

  opener.focus();
  fireEvent.click(opener);

  return { opener, dialog: screen.getByRole("dialog", { name: "Viewer" }) };
}

function pressEscape(dialog: HTMLElement) {
  const cancel = new Event("cancel", { cancelable: true });

  fireEvent(dialog, cancel);

  return cancel;
}

afterEach(() => {
  document.documentElement.removeAttribute("style");
});

describe("MediaModal", () => {
  it("opens modally on the requested control and locks document scrolling", () => {
    render(<ControlledModal />);

    const { dialog } = openViewer();

    expect(dialog).toHaveAttribute("open");
    expect(
      screen.getByRole("button", { name: "Preferred control" }),
    ).toHaveFocus();
    expect(document.documentElement.style.overflow).toBe("hidden");
  });

  it("closes on Escape and returns focus and scrolling to the page", () => {
    render(<ControlledModal />);
    const { opener, dialog } = openViewer();

    const cancel = pressEscape(dialog);

    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog).not.toHaveAttribute("open");
    expect(opener).toHaveFocus();
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("keeps a non-dismissible modal open on Escape and native close requests", () => {
    render(<ControlledModal dismissible={false} />);
    const { dialog } = openViewer();

    pressEscape(dialog);

    expect(dialog).toHaveAttribute("open");

    (dialog as HTMLDialogElement).close();
    fireEvent(dialog, new Event("close"));

    expect(dialog).toHaveAttribute("open");
    expect(document.documentElement.style.overflow).toBe("hidden");
  });

  it("reports a browser-initiated close so controlled state stays in sync", () => {
    const onClose = vi.fn();
    render(
      <MediaModal open onClose={onClose} aria-label="Viewer">
        <p>Media</p>
      </MediaModal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Viewer" });

    (dialog as HTMLDialogElement).close();
    fireEvent(dialog, new Event("close"));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes only the innermost nested modal on Escape and native close", () => {
    const closeOuter = vi.fn();
    const closeInner = vi.fn();
    render(
      <MediaModal open onClose={closeOuter} aria-label="Details">
        <MediaModal open onClose={closeInner} aria-label="Viewer">
          <p>Media</p>
        </MediaModal>
      </MediaModal>,
    );
    const inner = screen.getByRole("dialog", { name: "Viewer" });

    pressEscape(inner);
    (inner as HTMLDialogElement).close();
    fireEvent(inner, new Event("close"));

    expect(closeInner).toHaveBeenCalledTimes(2);
    expect(closeOuter).not.toHaveBeenCalled();
  });

  it("restores focus and scrolling when unmounted while open", () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    onTestFinished(() => opener.remove());
    opener.focus();
    const { unmount } = render(
      <MediaModal open onClose={() => {}} aria-label="Viewer">
        <button type="button">Inside</button>
      </MediaModal>,
    );
    screen.getByRole("button", { name: "Inside" }).focus();

    unmount();

    expect(opener).toHaveFocus();
    expect(document.documentElement.style.overflow).toBe("");
  });
});
