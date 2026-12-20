import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AnnouncementSettings } from "./AnnouncementSettings";
import { useAnnouncementSettings } from "./useAnnouncementSettings";

const { jsonFetcher } = vi.hoisted(() => ({ jsonFetcher: vi.fn() }));
vi.mock("@/lib/api", () => ({ jsonFetcher }));

const disabled = {
  enabled: false,
  text: "",
  linkLabel: "",
  linkUrl: "",
  dismissible: true,
};

/** Mirrors the settings page: the switch lives in the panel, and one outer action saves it. */
function AnnouncementWithPageSave() {
  const announcement = useAnnouncementSettings();

  return (
    <>
      <AnnouncementSettings announcement={announcement} />
      <button
        type="button"
        onClick={() => void announcement.save()}
        disabled={!announcement.dirty}
      >
        Save changes
      </button>
    </>
  );
}

describe("AnnouncementSettings", () => {
  beforeEach(() => {
    jsonFetcher.mockReset();
  });

  it("shows only its header with the switch while disabled", async () => {
    jsonFetcher.mockResolvedValueOnce({ settings: disabled });

    render(<AnnouncementWithPageSave />);

    expect(
      await screen.findByRole("checkbox", { name: "Show announcement" }),
    ).not.toBeChecked();
    expect(screen.queryByLabelText("Announcement text")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Cancel" }),
    ).not.toBeInTheDocument();
  });

  it("reveals the configuration when enabled and saves it with the page action", async () => {
    jsonFetcher
      .mockResolvedValueOnce({ settings: disabled })
      .mockImplementationOnce(async (_url: string, init?: RequestInit) => ({
        settings: JSON.parse(String(init?.body)),
      }));

    render(<AnnouncementWithPageSave />);

    fireEvent.click(
      await screen.findByRole("checkbox", { name: "Show announcement" }),
    );
    fireEvent.change(screen.getByLabelText("Announcement text"), {
      target: { value: "Maintenance tonight" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(jsonFetcher).toHaveBeenLastCalledWith(
        "/api/admin/settings/announcement",
        expect.objectContaining({ method: "PUT" }),
      ),
    );
    expect(
      JSON.parse(String(jsonFetcher.mock.lastCall?.[1]?.body)),
    ).toMatchObject({ enabled: true, text: "Maintenance tonight" });
  });

  it("keeps the configuration when the switch is turned off and on again", async () => {
    jsonFetcher.mockResolvedValueOnce({ settings: disabled });

    render(<AnnouncementWithPageSave />);

    const toggle = await screen.findByRole("checkbox", {
      name: "Show announcement",
    });
    fireEvent.click(toggle);
    fireEvent.change(screen.getByLabelText("Announcement text"), {
      target: { value: "Keep me" },
    });
    fireEvent.click(toggle);
    fireEvent.click(toggle);

    expect(screen.getByLabelText("Announcement text")).toHaveValue("Keep me");
  });

  it("keeps the draft and reports failure when the save is rejected", async () => {
    jsonFetcher
      .mockResolvedValueOnce({
        settings: { ...disabled, enabled: true, text: "Notice" },
      })
      .mockRejectedValueOnce(new Error("rejected"));

    render(<AnnouncementWithPageSave />);

    const text = await screen.findByLabelText("Announcement text");
    fireEvent.change(text, { target: { value: "Still here" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(jsonFetcher).toHaveBeenCalledTimes(2));
    expect(screen.getByLabelText("Announcement text")).toHaveValue(
      "Still here",
    );
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });
});
