import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MediaPicker } from "./MediaPicker";

const asset = {
  id: "uploaded-image",
  url: "/media/uploaded-image",
  alt: null,
  mime: "image/png",
  width: 1,
  height: 1,
  filename: "cover.png",
  originalMime: "image/png",
  size: 128,
  caption: null,
  description: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: null,
};

vi.mock("../MediaDialog", () => ({
  MediaDialog: ({ children }: { children: React.ReactNode }) => (
    <div role="dialog">{children}</div>
  ),
}));
vi.mock("../MediaBrowser/MediaBrowser", () => ({
  initialMediaQuery: {},
  MediaBrowser: ({
    onAsset,
    all,
    view,
    onView,
    renderPanel,
  }: {
    onAsset: (value: typeof asset) => void;
    all?: boolean;
    view: "grid" | "list";
    onView: (view: "grid" | "list") => void;
    renderPanel?: (helpers: {
      moveAssets: (ids: string[]) => void;
    }) => React.ReactNode;
  }) => (
    <>
      <button type="button" data-mixed={all} onClick={() => onAsset(asset)}>
        Existing image
      </button>
      <button type="button" onClick={() => onView("list")}>
        {view} view
      </button>
      {renderPanel?.({ moveAssets: vi.fn() })}
    </>
  ),
}));
vi.mock("../MediaDetails/MediaDetails", () => ({
  MediaDetails: ({
    id,
    onUse,
  }: {
    id: string;
    onUse?: (value: typeof asset) => void;
  }) => (
    <section aria-label={`Details for ${id}`}>
      <button type="button" onClick={() => onUse?.(asset)}>
        Use this image
      </button>
    </section>
  ),
}));
vi.mock("../MediaUploads/MediaUploads", () => ({
  MediaUploads: ({
    onUploaded,
  }: {
    onUploaded: (assets: (typeof asset)[], complete: boolean) => void;
  }) => (
    <>
      <button type="button" onClick={() => onUploaded([asset], true)}>
        Upload image
      </button>
      <button type="button" onClick={() => onUploaded([asset], false)}>
        Finish partial upload
      </button>
    </>
  ),
}));

describe("MediaPicker", () => {
  it("selects and confirms a single choice", () => {
    const onConfirm = vi.fn();
    render(<MediaPicker onCancel={vi.fn()} onConfirm={onConfirm} />);

    expect(screen.queryByRole("region", { name: /Details for/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Existing image" }));
    fireEvent.click(screen.getByRole("button", { name: "grid view" }));
    expect(screen.getByRole("button", { name: "list view" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Upload image" }));
    expect(screen.queryByRole("tab")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Use selection" }));
    expect(onConfirm).toHaveBeenCalledWith([asset]);
  });

  it("keeps multi-select counts and confirmation for limited pickers", () => {
    const onConfirm = vi.fn();
    render(<MediaPicker limit={2} onCancel={vi.fn()} onConfirm={onConfirm} />);

    fireEvent.click(screen.getByRole("button", { name: "Existing image" }));
    expect(screen.getByRole("status")).toHaveTextContent("Selected 1 / 2");
    fireEvent.click(screen.getByRole("button", { name: "Use selection" }));
    expect(onConfirm).toHaveBeenCalledWith([asset]);
  });

  it("does not select a partial batch and cancellation does not confirm", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<MediaPicker onCancel={onCancel} onConfirm={onConfirm} />);

    fireEvent.click(
      screen.getByRole("button", { name: "Finish partial upload" }),
    );

    expect(
      screen.getByRole("button", { name: "Use selection" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("enables mixed asset browsing only when explicitly configured", () => {
    const { rerender } = render(
      <MediaPicker mode="mixed" onCancel={vi.fn()} onConfirm={vi.fn()} />,
    );

    expect(
      screen.getByRole("button", { name: "Existing image" }),
    ).toHaveAttribute("data-mixed", "true");

    rerender(<MediaPicker onCancel={vi.fn()} onConfirm={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: "Existing image" }),
    ).toHaveAttribute("data-mixed", "false");
  });
});
