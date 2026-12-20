import { APPEARANCE_CATALOG, DEFAULT_APPEARANCE } from "@nextpress/shared";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AppearanceSettings from "./AppearanceSettings";

const { jsonFetcher } = vi.hoisted(() => ({ jsonFetcher: vi.fn() }));
vi.mock("@/lib/api", () => ({ jsonFetcher }));

const customised = {
  ...DEFAULT_APPEARANCE,
  templateSettings: {
    minimal: { accent: "teal", showCarousel: true, showSidebar: false },
    magazine: {
      accent: "gold",
      showCarousel: false,
      showSidebar: true,
      featuredLayout: "briefs",
    },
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

    const accent = await screen.findByRole("combobox", {
      name: "Accent colour",
    });
    expect(accent).toHaveValue("burnt-orange");
    fireEvent.change(accent, { target: { value: "teal" } });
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

  it("stages the active template's sidebar and carousel toggles", async () => {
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
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Featured carousel" }),
    );
    expect(onChangeAction).toHaveBeenLastCalledWith(
      expect.objectContaining({
        templateSettings: expect.objectContaining({
          minimal: expect.objectContaining({ showCarousel: true }),
        }),
      }),
      true,
    );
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
      await screen.findByRole("combobox", { name: "Accent colour" }),
    ).toHaveValue("burnt-orange");
  });

  it("shows the featured layout only for the Magazine template", async () => {
    jsonFetcher
      .mockResolvedValueOnce(DEFAULT_APPEARANCE)
      .mockResolvedValueOnce(APPEARANCE_CATALOG);
    render(<AppearanceSettings onChangeAction={vi.fn()} />);

    await screen.findByRole("combobox", { name: "Accent colour" });
    expect(
      screen.queryByRole("combobox", { name: "Featured layout" }),
    ).not.toBeInTheDocument();
  });
});
