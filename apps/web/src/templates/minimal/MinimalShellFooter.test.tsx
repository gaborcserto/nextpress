import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LocaleProvider } from "@/lib/i18n/client";

import { MinimalShellFooter } from "./MinimalShellFooter";

function renderFooter(rssLabel: string | null) {
  return render(
    <LocaleProvider locale="en">
      <MinimalShellFooter
        siteName="Daily News"
        footerMenu={[]}
        rssLabel={rssLabel}
      />
    </LocaleProvider>,
  );
}

describe("Minimal footer RSS link", () => {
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

describe("Minimal footer identity", () => {
  it("places the site name beside the copyright year, once", () => {
    renderFooter(null);

    expect(
      screen.getByText(`Daily News · © ${new Date().getFullYear()}`),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Daily News/)).toHaveLength(1);
  });
});
