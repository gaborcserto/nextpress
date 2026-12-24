import { render, screen, waitFor } from "@testing-library/react";
import { createElement, type AnchorHTMLAttributes } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { jsonFetcher } = vi.hoisted(() => ({ jsonFetcher: vi.fn() }));

vi.mock("@/lib/api", () => ({ jsonFetcher }));
vi.mock("next/link", () => ({
  default: ({ children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) =>
    createElement("a", props, children),
}));

import { HomepageGate } from "./HomepageGate";

describe("HomepageGate", () => {
  beforeEach(() => {
    jsonFetcher.mockReset();
  });

  it("renders its content with the Homepage id the API selects", async () => {
    jsonFetcher.mockResolvedValueOnce({
      id: "home-page",
      title: "Home",
      status: "PUBLISHED",
    });
    const children = vi.fn((id: string) => <p>Editing {id}</p>);

    render(<HomepageGate>{children}</HomepageGate>);

    expect(await screen.findByText("Editing home-page")).toBeVisible();
    expect(jsonFetcher).toHaveBeenCalledWith(
      "/api/pages?select=homepage",
      expect.any(Object),
    );
  });

  it("explains that installation creates the Homepage, without a page-creation link, and renders no content", async () => {
    jsonFetcher.mockResolvedValueOnce({ id: null, title: null, status: null });
    const children = vi.fn(() => <p>Should not render</p>);

    render(<HomepageGate>{children}</HomepageGate>);

    expect(
      await screen.findByText("The Homepage is created during installation", {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(children).not.toHaveBeenCalled();
  });

  it("reports a failed lookup instead of an empty editor", async () => {
    jsonFetcher.mockRejectedValueOnce(new Error("offline"));

    render(<HomepageGate>{() => <p>Should not render</p>}</HomepageGate>);

    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
  });
});
