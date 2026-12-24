import { render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname }));

import Breadcrumbs from "./Breadcrumbs";

afterEach(() => vi.unstubAllGlobals());

describe("Breadcrumbs", () => {
  it("shows Admin / Dashboard on the dashboard route", () => {
    usePathname.mockReturnValue("/admin");
    render(<Breadcrumbs />);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(nav).getByRole("link", { name: "Admin" })).toHaveAttribute(
      "href",
      "/admin",
    );
    expect(within(nav).getByText("Dashboard")).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("keeps ancestor links and marks the current page", () => {
    usePathname.mockReturnValue("/admin/posts/new");
    render(<Breadcrumbs />);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(nav).getByRole("link", { name: "Admin" })).toHaveAttribute(
      "href",
      "/admin",
    );
    expect(within(nav).getByRole("link", { name: "Posts" })).toHaveAttribute(
      "href",
      "/admin/posts",
    );
    expect(within(nav).getByText("Create Post")).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it.each([
    ["/admin/taxonomy", "Taxonomy"],
    ["/admin/pages/123/revisions", "Revisions"],
    ["/admin/homepage", "Homepage"],
    ["/admin/homepage/revisions", "Revisions"],
  ])("labels the current route %s", (path, label) => {
    usePathname.mockReturnValue(path);
    render(<Breadcrumbs />);
    expect(screen.getByText(label)).toHaveAttribute("aria-current", "page");
  });

  it("keeps the full detail title available on the current breadcrumb", async () => {
    const title =
      "A long article title that remains available on narrow mobile screens";
    usePathname.mockReturnValue("/admin/posts/dev-seed-post-long-form");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ item: { title } }),
      }),
    );
    render(<Breadcrumbs />);
    await waitFor(() =>
      expect(screen.getByText(title)).toHaveAttribute("title", title),
    );
    expect(screen.getByText(title)).toHaveAttribute("aria-current", "page");
  });

  it.each([
    ["Ada Lovelace", "ada@example.com", "Ada Lovelace"],
    [null, "ada@example.com", "ada@example.com"],
  ])(
    "shows the account identity after loading",
    async (name, email, expected) => {
      usePathname.mockReturnValue("/admin/users/user-1/edit");

      let resolveFetch: (value: unknown) => void = () => {};

      vi.stubGlobal(
        "fetch",
        vi.fn().mockReturnValue(
          new Promise((resolve) => {
            resolveFetch = resolve;
          }),
        ),
      );
      render(<Breadcrumbs />);

      expect(screen.queryByText("user-1")).not.toBeInTheDocument();
      resolveFetch({
        ok: true,
        json: async () => [{ id: "user-1", name, email }],
      });
      expect(await screen.findByText(expected)).toBeInTheDocument();
    },
  );
});
