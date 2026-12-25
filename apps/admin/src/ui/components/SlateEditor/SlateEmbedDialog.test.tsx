import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SlateEmbedDialog } from "./SlateEmbedDialog";

import type { EmbedElement } from "./slate.embed";

function renderDialog({
  current = null,
  onRemove,
}: {
  current?: EmbedElement | null;
  onRemove?: () => void;
} = {}) {
  const onCancel = vi.fn();
  const onConfirm = vi.fn();

  render(
    <SlateEmbedDialog
      current={current}
      onCancel={onCancel}
      onConfirm={onConfirm}
      onRemove={onRemove}
    />,
  );

  return {
    onCancel,
    onConfirm,
    url: screen.getByRole("textbox", { name: "Public content URL" }),
  };
}

describe("SlateEmbedDialog", () => {
  it("explains an unsupported website and keeps insertion disabled", () => {
    const { url } = renderDialog();

    fireEvent.change(url, {
      target: { value: "https://example.com/watch?v=dQw4w9WgXcQ" },
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This website is not a supported embed provider.",
    );
    expect(screen.getByRole("button", { name: "Insert embed" })).toBeDisabled();
  });

  it("rejects plain http addresses with a message that names the https requirement", () => {
    const { url } = renderDialog();

    fireEvent.change(url, {
      target: { value: "http://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Use an https address.",
    );
  });

  it("detects the provider, inserts only the canonical reference and loads no frame by default", () => {
    const { url, onConfirm } = renderDialog();

    fireEvent.change(url, {
      target: { value: "https://youtu.be/dQw4w9WgXcQ?si=share" },
    });

    expect(screen.getByText("Detected YouTube, Video.")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.querySelector("iframe")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Insert embed" }));

    expect(onConfirm).toHaveBeenCalledWith({
      embed: {
        provider: "youtube",
        kind: "video",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        contentId: "dQw4w9WgXcQ",
      },
      align: undefined,
    });
  });

  it("loads a provider preview only when the editor requests it", () => {
    const { url } = renderDialog();

    fireEvent.change(url, { target: { value: "https://vimeo.com/76979871" } });
    expect(document.querySelector("iframe")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Load preview" }));

    const frame = document.querySelector("iframe");
    expect(frame).toHaveAttribute(
      "src",
      "https://player.vimeo.com/video/76979871?dnt=1",
    );
    expect(frame?.getAttribute("sandbox")).not.toContain(
      "allow-top-navigation",
    );
  });

  it("offers alignment for portrait media and passes the chosen value on submit", () => {
    const { url, onConfirm } = renderDialog();

    fireEvent.change(url, {
      target: {
        value: "https://www.tiktok.com/@scout2015/video/6718335390845095686",
      },
    });
    fireEvent.change(screen.getByLabelText("Alignment"), {
      target: { value: "left" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Insert embed" }));

    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ align: "left" }),
    );
  });

  it("does not offer alignment for landscape media", () => {
    const { url } = renderDialog();

    fireEvent.change(url, { target: { value: "https://vimeo.com/76979871" } });

    expect(screen.queryByLabelText("Alignment")).toBeNull();
  });

  it("edits an existing embed and removes it on request", () => {
    const onRemove = vi.fn();
    renderDialog({
      current: {
        type: "embed",
        provider: "vimeo",
        kind: "video",
        url: "https://vimeo.com/76979871",
        contentId: "76979871",
        children: [{ text: "" }],
      },
      onRemove,
    });

    expect(
      screen.getByRole("dialog", { name: "Edit embed" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Public content URL" }),
    ).toHaveValue("https://vimeo.com/76979871");

    fireEvent.click(screen.getByRole("button", { name: "Remove embed" }));

    expect(onRemove).toHaveBeenCalledOnce();
  });
});
