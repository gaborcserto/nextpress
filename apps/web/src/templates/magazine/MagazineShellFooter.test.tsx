import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LocaleProvider } from "@/lib/i18n/client";

import { MagazineShellFooter } from "./MagazineShellFooter";

function renderFooter(rssLabel: string | null) {
  return render(
    <LocaleProvider locale="en">
      <MagazineShellFooter
        siteName="Daily News"
        menus={{ header: [], footer: [], sidebar: [] }}
        rssLabel={rssLabel}
      />
    </LocaleProvider>,
  );
}

describe("Magazine footer RSS link", () => {
  it("names the feed link accessibly and points it at the feed", () => {
    renderFooter("RSS feed");

    const feedLink = screen.getByRole("link", { name: "RSS feed" });

    expect(feedLink).toHaveAttribute("href", "/rss.xml");
    expect(feedLink).toHaveAttribute("title", "RSS feed");
  });

  it("shows the server-localized label as the tooltip and accessible name", () => {
    renderFooter("RSS-hírcsatorna");

    expect(
      screen.getByRole("link", { name: "RSS-hírcsatorna" }),
    ).toHaveAttribute("title", "RSS-hírcsatorna");
  });

  it("is absent while no label is supplied", () => {
    renderFooter(null);

    expect(
      screen.queryByRole("link", { name: "RSS feed" }),
    ).not.toBeInTheDocument();
  });
});

describe("Magazine footer identity", () => {
  it("names the site once, in the brand, and leaves only the copyright symbol and year in the bottom row", () => {
    renderFooter(null);

    expect(screen.getAllByText(/Daily News/)).toHaveLength(1);
    expect(
      screen.getByText(`© ${new Date().getFullYear()}`, { exact: true }),
    ).toBeInTheDocument();
  });
});
