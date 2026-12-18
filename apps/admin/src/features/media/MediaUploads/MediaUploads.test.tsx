import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef, StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiRequestError } from "@/lib/api/client";
import { AdminLocaleProvider } from "@/lib/i18n/admin-locale";

import { MediaUploads } from "./MediaUploads";

const { jsonFetcher, showToast, updateToast } = vi.hoisted(() => ({
  jsonFetcher: vi.fn(),
  showToast: vi.fn(),
  updateToast: vi.fn(),
}));
vi.mock("@/ui/utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ui/utils")>()),
  showToast,
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  jsonFetcher,
}));
const pdf = new File(["%PDF"], "report.pdf", { type: "application/pdf" });
const asset = {
  id: "report",
  url: "/media/report",
  alt: null,
  mime: pdf.type,
  width: null,
  height: null,
  filename: pdf.name,
  originalMime: pdf.type,
  size: pdf.size,
  caption: null,
  description: null,
  createdAt: "2026-11-24T12:00:00.000Z",
  updatedAt: null,
};

beforeEach(() => {
  jsonFetcher.mockReset();
  showToast.mockReset().mockReturnValue(updateToast);
  updateToast.mockReset();
});

describe("MediaUploads", () => {
  it("exposes the native input for integrated upload controls", () => {
    const pickerRef = createRef<HTMLInputElement>();
    render(
      <MediaUploads integrated pickerRef={pickerRef} onUploaded={vi.fn()} />,
    );

    expect(pickerRef.current).toHaveAttribute("type", "file");
    expect(screen.queryByRole("button", { name: "Browse files" })).toBeNull();
  });
  it("presents GIF guidance in Hungarian for the stable animation issue", async () => {
    const image = new File(["image"], "animated.png", { type: "image/png" });
    Object.defineProperty(image, "arrayBuffer", {
      value: async () => new ArrayBuffer(5),
    });
    jsonFetcher.mockRejectedValueOnce(
      new ApiRequestError(
        "Internal diagnostic",
        400,
        "validation.unsupportedMediaAnimation",
      ),
    );
    const { container } = render(
      <AdminLocaleProvider locale="hu">
        <MediaUploads onUploaded={vi.fn()} />
      </AdminLocaleProvider>,
    );

    fireEvent.drop(container.firstElementChild ?? container, {
      dataTransfer: { files: [image] },
    });

    expect(
      await screen.findByText(/Animált képekhez használjon GIF formátumot/),
    ).toBeVisible();
    expect(screen.queryByText("Internal diagnostic")).not.toBeInTheDocument();
  });

  it("uploads every file dropped when the panel mounts in Strict Mode", async () => {
    const second = new File(["%PDF"], "second.pdf", {
      type: "application/pdf",
    });
    const onUploaded = vi.fn();
    jsonFetcher.mockResolvedValueOnce(asset).mockResolvedValueOnce({
      ...asset,
      id: "second",
      filename: second.name,
    });

    render(
      <StrictMode>
        <MediaUploads
          documents
          droppedFiles={[pdf, second]}
          onUploaded={onUploaded}
        />
      </StrictMode>,
    );

    await waitFor(() => expect(jsonFetcher).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(onUploaded).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ id: "report" }),
          expect.objectContaining({ id: "second" }),
        ]),
        true,
      ),
    );
  });
  it("rejects multiple files in single-file mode before uploading", () => {
    const { container } = render(
      <MediaUploads multiple={false} documents onUploaded={vi.fn()} />,
    );
    const input = container.querySelector("input");
    const dropZone = container.querySelector("section");

    expect(input).not.toHaveAttribute("multiple");
    expect(dropZone).toHaveClass(
      "w-full",
      "border-dashed",
      "bg-(--surface-rail)",
    );
    const browseButton = screen.getByRole("button", { name: "Browse file" });
    const browseAction = browseButton.querySelector("span");
    expect(browseButton).toBeEnabled();
    expect(browseButton).toHaveClass(
      "inline-flex",
      "group",
      "focus-visible:outline-(--focus-color)",
    );
    expect(browseButton).not.toHaveClass("hover:underline");
    expect(browseAction).toHaveClass(
      "inline-flex",
      "items-center",
      "gap-2",
      "border-b",
      "border-transparent",
      "group-hover:border-current",
      "group-focus-visible:border-current",
    );
    expect(browseAction?.firstElementChild).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    fireEvent.drop(container.firstElementChild ?? container, {
      dataTransfer: { files: [pdf, pdf] },
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Choose one file.");
    expect(jsonFetcher).not.toHaveBeenCalled();
  });

  it("uses the document endpoint for a PDF in mixed mode and retries a transport failure", async () => {
    const onUploaded = vi.fn();
    jsonFetcher
      .mockRejectedValueOnce(new Error("Unavailable"))
      .mockResolvedValueOnce(asset);
    const { container } = render(<MediaUploads all onUploaded={onUploaded} />);

    expect(container.querySelector("input")).toHaveAttribute("multiple");
    fireEvent.drop(container.firstElementChild ?? container, {
      dataTransfer: { files: [pdf] },
    });

    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => expect(onUploaded).toHaveBeenCalledWith([asset], true));
    expect(jsonFetcher).toHaveBeenLastCalledWith(
      "/api/documents?filename=report.pdf",
      expect.objectContaining({ method: "POST", body: pdf }),
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove from upload list report.pdf",
      }),
    );

    expect(screen.queryByText("report.pdf")).not.toBeInTheDocument();
    expect(jsonFetcher).toHaveBeenCalledTimes(2);
  });

  it.each([
    { successes: 2, message: "Uploaded 2 of 2 files", type: "success" },
    {
      successes: 1,
      message: "Uploaded 1 of 2 files. Check the upload list for details.",
      type: "error",
    },
    {
      successes: 0,
      message: "No files uploaded. Check the upload list for details.",
      type: "error",
    },
  ])(
    "reports a batch with $successes successful uploads",
    async ({ successes, message, type }) => {
      const second = new File(["%PDF"], "second.pdf", {
        type: "application/pdf",
      });
      const onUploaded = vi.fn();
      const onAssetUploaded = vi.fn();

      for (let index = 0; index < 2; index++) {
        if (index < successes) {
          jsonFetcher.mockResolvedValueOnce({ ...asset, id: `asset-${index}` });
        } else {
          jsonFetcher.mockRejectedValueOnce(new Error("Unavailable"));
        }
      }

      const { container } = render(
        <MediaUploads
          documents
          folderId="folder-1"
          onUploaded={onUploaded}
          onAssetUploaded={onAssetUploaded}
        />,
      );

      fireEvent.drop(container.firstElementChild ?? container, {
        dataTransfer: { files: [pdf, second] },
      });

      await waitFor(() =>
        expect(updateToast).toHaveBeenLastCalledWith(message, type),
      );
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).toHaveBeenCalledWith(
        "Uploading files: 0 of 2 completed",
        "loading",
      );
      expect(updateToast).toHaveBeenCalledWith(
        "Uploading files: 1 of 2 completed",
        "loading",
      );
      expect(jsonFetcher).toHaveBeenCalledWith(
        expect.stringContaining("folderId=folder-1"),
        expect.anything(),
      );
      expect(onAssetUploaded).toHaveBeenCalledTimes(successes);

      if (successes < 2) {
        expect(
          screen.getAllByText(/Upload failed\. Check the file or try again\./),
        ).toHaveLength(2 - successes);
      }
    },
  );
});
