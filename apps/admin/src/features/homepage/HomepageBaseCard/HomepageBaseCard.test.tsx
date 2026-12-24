import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import { fireEvent, render, screen } from "@testing-library/react";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { jsonFetcher } = vi.hoisted(() => ({ jsonFetcher: vi.fn() }));

vi.mock("@/lib/api", () => ({ jsonFetcher }));

import { HomepageBaseCard } from "./HomepageBaseCard";

const publishedPages = {
  items: [
    { id: "about", title: "About us" },
    { id: "contact", title: "Contact" },
  ],
};

beforeEach(() => {
  jsonFetcher.mockReset();
  jsonFetcher.mockResolvedValue(publishedPages);
});

describe("HomepageBaseCard", () => {
  it("shows the latest-stories controls by default and changes the limit within bounds", () => {
    const patch = vi.fn();
    render(
      <HomepageBaseCard
        value={DEFAULT_HOMEPAGE_SETTINGS}
        basePage={null}
        disabled={false}
        patch={patch}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Latest stories" }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.change(screen.getByLabelText("Number of stories"), {
      target: { value: "99" },
    });

    expect(patch).toHaveBeenCalledWith({
      base: {
        ...DEFAULT_HOMEPAGE_SETTINGS.base,
        latest: { ...DEFAULT_HOMEPAGE_SETTINGS.base.latest, limit: 24 },
      },
    });
  });

  it("disables the selected-page choice, with its reason, while no published page exists", async () => {
    const patch = vi.fn();
    jsonFetcher.mockResolvedValue({ items: [] });
    // A fresh cache, so pages loaded by the other tests do not make the choice available.
    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <HomepageBaseCard
          value={DEFAULT_HOMEPAGE_SETTINGS}
          basePage={null}
          disabled={false}
          patch={patch}
        />
      </SWRConfig>,
    );

    const choice = screen.getByRole("button", { name: "Selected page" });
    expect(choice).toBeDisabled();
    expect(
      await screen.findByText(/No published standard page yet/),
    ).toBeInTheDocument();
    fireEvent.click(choice);

    expect(patch).not.toHaveBeenCalled();
  });

  it("loads only published standard pages and selects one as the base", async () => {
    const patch = vi.fn();
    render(
      <HomepageBaseCard
        value={{
          ...DEFAULT_HOMEPAGE_SETTINGS,
          base: {
            ...DEFAULT_HOMEPAGE_SETTINGS.base,
            mode: "page",
            pageId: null,
          },
        }}
        basePage={null}
        disabled={false}
        patch={patch}
      />,
    );

    const picker = await screen.findByRole("combobox", { name: "Page" });

    expect(
      screen.getByRole("option", { name: "About us" }),
    ).toBeInTheDocument();
    fireEvent.change(picker, { target: { value: "contact" } });
    expect(patch).toHaveBeenLastCalledWith({
      base: {
        ...DEFAULT_HOMEPAGE_SETTINGS.base,
        mode: "page",
        pageId: "contact",
      },
    });
  });

  it("warns that a selected page which is no longer published falls back to the latest stories", () => {
    render(
      <HomepageBaseCard
        value={{
          ...DEFAULT_HOMEPAGE_SETTINGS,
          base: {
            ...DEFAULT_HOMEPAGE_SETTINGS.base,
            mode: "page",
            pageId: "draft-page",
          },
        }}
        basePage={{
          id: "draft-page",
          title: "Draft page",
          slug: "draft",
          available: false,
        }}
        disabled={false}
        patch={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/The selected page is not published/),
    ).toBeVisible();
  });
});
