import { MediaDetailsSchema } from "@nextpress/shared/media";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminLocaleProvider } from "@/lib/i18n/admin-locale";

import { MetadataForm } from "./MetadataForm";

const { jsonFetcher } = vi.hoisted(() => ({ jsonFetcher: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  jsonFetcher,
  apiFetch: vi.fn(),
}));

const asset = MediaDetailsSchema.parse({
  id: "ckmediaassetone0000000001",
  url: "/uploads/cover.png",
  mime: "image/png",
  width: 800,
  height: 600,
  alt: "A cover",
  title: "Cover",
  filename: "cover.png",
  originalMime: "image/png",
  size: 1200,
  caption: null,
  description: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: null,
  inUse: false,
});

function renderForm() {
  return render(
    <AdminLocaleProvider locale="en">
      <MetadataForm
        asset={asset}
        endpoint={`/api/media/${asset.id}/metadata`}
        onChange={vi.fn()}
        onClose={vi.fn()}
        onDelete={vi.fn()}
      />
    </AdminLocaleProvider>,
  );
}

describe("media metadata Save follows the saved record", () => {
  beforeEach(() => {
    jsonFetcher.mockReset();
  });

  it("stays disabled for an unchanged record, enables for a change, and disables again when reverted", () => {
    renderForm();
    const save = screen.getByRole("button", { name: "Save metadata" });
    const title = screen.getByRole("textbox", { name: "Display title" });

    expect(save).toBeDisabled();

    fireEvent.change(title, { target: { value: "Cover photo" } });
    expect(save).toBeEnabled();

    fireEvent.change(title, { target: { value: "Cover" } });
    expect(save).toBeDisabled();
  });

  it("treats surrounding whitespace in an unchanged title as no change", () => {
    renderForm();

    fireEvent.change(screen.getByRole("textbox", { name: "Display title" }), {
      target: { value: "  Cover  " },
    });

    expect(
      screen.getByRole("button", { name: "Save metadata" }),
    ).toBeDisabled();
  });

  it("returns to disabled after a successful save, and keeps the change enabled after a failed one", async () => {
    jsonFetcher.mockRejectedValueOnce(new Error("offline"));
    renderForm();
    const save = screen.getByRole("button", { name: "Save metadata" });
    const title = screen.getByRole("textbox", { name: "Display title" });

    fireEvent.change(title, { target: { value: "Cover photo" } });
    fireEvent.click(save);
    await waitFor(() => expect(jsonFetcher).toHaveBeenCalledTimes(1));
    expect(title).toHaveValue("Cover photo");
    expect(save).toBeEnabled();

    jsonFetcher.mockResolvedValueOnce({ ...asset, title: "Cover photo" });
    fireEvent.click(save);
    await waitFor(() => expect(save).toBeDisabled());
    expect(jsonFetcher).toHaveBeenCalledTimes(2);
  });
});
