import { render, screen, waitFor } from "@testing-library/react";
import { createElement, type AnchorHTMLAttributes } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HomepageRedirect } from "./HomepageRedirect";

// The router must keep its identity across renders, as Next.js does, so the effect runs once.
const { jsonFetcher, replace, router } = vi.hoisted(() => {
  const replaceRoute = vi.fn();

  return {
    jsonFetcher: vi.fn(),
    replace: replaceRoute,
    router: { replace: replaceRoute },
  };
});

vi.mock("@/lib/api", () => ({ jsonFetcher }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));
vi.mock("next/link", () => ({
  default: ({ children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) =>
    createElement("a", props, children),
}));

describe("HomepageRedirect", () => {
  beforeEach(() => {
    jsonFetcher.mockReset();
    replace.mockReset();
  });

  it("opens the Home page editor for the page the API selects as homepage", async () => {
    jsonFetcher.mockResolvedValueOnce({ id: "home-page", title: "Home" });

    render(<HomepageRedirect />);

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/admin/pages/home-page"),
    );
    expect(jsonFetcher).toHaveBeenCalledWith(
      "/api/pages?select=homepage",
      expect.any(Object),
    );
  });

  it("offers to create a Home page when none is selected", async () => {
    jsonFetcher.mockResolvedValueOnce({ id: null, title: null });

    render(<HomepageRedirect />);

    expect(
      await screen.findByRole("link", { name: "Create a page" }),
    ).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
