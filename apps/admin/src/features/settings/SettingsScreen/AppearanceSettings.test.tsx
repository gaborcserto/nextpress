import { APPEARANCE_CATALOG, DEFAULT_APPEARANCE } from "@nextpress/shared";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AppearanceSettings from "./AppearanceSettings";

import type { Appearance } from "@nextpress/shared";

const { jsonFetcher } = vi.hoisted(() => ({ jsonFetcher: vi.fn() }));
vi.mock("@/lib/api", () => ({ jsonFetcher }));

const customised = {
  ...DEFAULT_APPEARANCE,
  templateSettings: {
    minimal: { accent: "teal", showSidebar: false },
    magazine: { accent: "gold", showSidebar: true },
  },
};

describe("AppearanceSettings", () => {
  beforeEach(() => {
    jsonFetcher.mockReset();
  });

  it("stages accent edits for the shared settings save", async () => {
    jsonFetcher
      .mockResolvedValueOnce(DEFAULT_APPEARANCE)
      .mockResolvedValueOnce(APPEARANCE_CATALOG);
    const onChangeAction = vi.fn();
    render(<AppearanceSettings onChangeAction={onChangeAction} />);

    const burntOrange = await screen.findByRole("radio", {
      name: "Burnt orange",
    });
    expect(burntOrange).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Teal" }));
    expect(onChangeAction).toHaveBeenLastCalledWith(
      {
        ...DEFAULT_APPEARANCE,
        templateSettings: {
          ...DEFAULT_APPEARANCE.templateSettings,
          minimal: {
            ...DEFAULT_APPEARANCE.templateSettings.minimal,
            accent: "teal",
          },
        },
      },
      true,
    );
  });

  it("stages the active template's sidebar and leaves homepage sections to the Home page", async () => {
    jsonFetcher
      .mockResolvedValueOnce(DEFAULT_APPEARANCE)
      .mockResolvedValueOnce(APPEARANCE_CATALOG);
    const onChangeAction = vi.fn();
    render(<AppearanceSettings onChangeAction={onChangeAction} />);

    fireEvent.click(await screen.findByRole("checkbox", { name: "Sidebar" }));
    expect(onChangeAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        templateSettings: expect.objectContaining({
          minimal: expect.objectContaining({ showSidebar: false }),
        }),
      }),
      true,
    );
    // Carousel visibility and the featured layout are Home page settings, not Appearance controls.
    expect(
      screen.queryByRole("checkbox", { name: "Featured carousel" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the other template's settings when the template changes", async () => {
    jsonFetcher
      .mockResolvedValueOnce(customised)
      .mockResolvedValueOnce(APPEARANCE_CATALOG);
    const onChangeAction = vi.fn();
    render(<AppearanceSettings onChangeAction={onChangeAction} />);

    fireEvent.change(
      await screen.findByRole("combobox", { name: "Website template" }),
      { target: { value: "minimal" } },
    );

    expect(onChangeAction).toHaveBeenLastCalledWith(
      { ...customised, websiteTemplate: "minimal" },
      true,
    );
    expect(screen.getByRole("checkbox", { name: "Sidebar" })).not.toBeChecked();
  });

  it("restores the active template's defaults without touching the other", async () => {
    jsonFetcher
      .mockResolvedValueOnce({ ...customised, websiteTemplate: "magazine" })
      .mockResolvedValueOnce(APPEARANCE_CATALOG);
    const onChangeAction = vi.fn();
    render(<AppearanceSettings onChangeAction={onChangeAction} />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Restore template defaults",
      }),
    );

    expect(onChangeAction).toHaveBeenLastCalledWith(
      {
        ...customised,
        websiteTemplate: "magazine",
        templateSettings: {
          ...customised.templateSettings,
          magazine: DEFAULT_APPEARANCE.templateSettings.magazine,
        },
      },
      true,
    );
  });

  it("offers a retry when the stored selection is not in the catalog", async () => {
    jsonFetcher
      .mockResolvedValueOnce({ ...DEFAULT_APPEARANCE, websiteTemplate: "blog" })
      .mockResolvedValueOnce(APPEARANCE_CATALOG)
      .mockResolvedValueOnce(DEFAULT_APPEARANCE)
      .mockResolvedValueOnce(APPEARANCE_CATALOG);
    render(<AppearanceSettings onChangeAction={vi.fn()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load website appearance.",
    );
    expect(
      screen.queryByRole("button", { name: "Save appearance" }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Retry loading appearance" }),
    );

    expect(
      await screen.findByRole("radio", { name: "Burnt orange" }),
    ).toBeChecked();
  });

  it("shows the featured layout only for the Magazine template", async () => {
    jsonFetcher
      .mockResolvedValueOnce(DEFAULT_APPEARANCE)
      .mockResolvedValueOnce(APPEARANCE_CATALOG);
    render(<AppearanceSettings onChangeAction={vi.fn()} />);

    await screen.findByRole("group", { name: "Accent colour" });
    expect(
      screen.queryByRole("combobox", { name: "Featured layout" }),
    ).not.toBeInTheDocument();
  });

  it("stages the website color mode chosen on the shared segmented control", async () => {
    jsonFetcher
      .mockResolvedValueOnce(DEFAULT_APPEARANCE)
      .mockResolvedValueOnce(APPEARANCE_CATALOG);
    const onChangeAction = vi.fn();
    render(<AppearanceSettings onChangeAction={onChangeAction} />);

    const colorMode = await screen.findByRole("group", {
      name: "Website color mode",
    });
    expect(
      within(colorMode).getByRole("button", { name: "Light" }),
    ).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(within(colorMode).getByRole("button", { name: "Dark" }));

    expect(onChangeAction).toHaveBeenLastCalledWith(
      { ...DEFAULT_APPEARANCE, colorMode: "dark" },
      true,
    );
  });

  // Regression: the Settings page passed a new change handler on every render, which re-fetched the
  // saved appearance and reverted every template switch.
  describe("template switching with a parent that re-renders", () => {
    const saved: Appearance = {
      ...DEFAULT_APPEARANCE,
      websiteTemplate: "magazine",
    };

    function Parent({ onChange }: { onChange: (next: Appearance) => void }) {
      const [, setRevision] = useState(0);

      return (
        <AppearanceSettings
          onChangeAction={(selection) => {
            onChange(selection);
            setRevision((value) => value + 1);
          }}
        />
      );
    }

    function appearanceRequests() {
      return jsonFetcher.mock.calls.filter(
        ([url]) => url === "/api/admin/settings/appearance",
      ).length;
    }

    beforeEach(() => {
      jsonFetcher.mockImplementation(async (url: string) =>
        url.endsWith("/catalog") ? APPEARANCE_CATALOG : saved,
      );
    });

    it("switches Magazine to Minimal and keeps the selection", async () => {
      const onChange = vi.fn();
      render(<Parent onChange={onChange} />);

      fireEvent.change(
        await screen.findByRole("combobox", { name: "Website template" }),
        { target: { value: "minimal" } },
      );
      await act(async () => {});

      expect(
        screen.getByRole("combobox", { name: "Website template" }),
      ).toHaveValue("minimal");
      expect(onChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ websiteTemplate: "minimal" }),
      );
      expect(appearanceRequests()).toBe(1);
    });

    it("switches Minimal back to Magazine and keeps the selection", async () => {
      jsonFetcher.mockImplementation(async (url: string) =>
        url.endsWith("/catalog")
          ? APPEARANCE_CATALOG
          : { ...DEFAULT_APPEARANCE, websiteTemplate: "minimal" },
      );
      const onChange = vi.fn();
      render(<Parent onChange={onChange} />);

      fireEvent.change(
        await screen.findByRole("combobox", { name: "Website template" }),
        { target: { value: "magazine" } },
      );
      await act(async () => {});

      expect(
        screen.getByRole("combobox", { name: "Website template" }),
      ).toHaveValue("magazine");
      expect(onChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ websiteTemplate: "magazine" }),
      );
      expect(appearanceRequests()).toBe(1);
    });
  });
});
