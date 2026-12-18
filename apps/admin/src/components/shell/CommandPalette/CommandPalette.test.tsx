import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAdminLocale } from "@/lib/i18n/admin-locale";

import { CommandPalette } from "./CommandPalette";

const { pushMock, jsonFetcherMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  jsonFetcherMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pushMock }) }));
vi.mock("@/lib/api", () => ({ jsonFetcher: jsonFetcherMock }));

function listResponse(items: { id: string; title: string }[]) {
  return {
    items: items.map((item) => ({
      ...item,
      type: "POST",
      slug: item.id,
      excerpt: null,
      status: "PUBLISHED",
      publishedAt: null,
      publicationState: "PUBLISHED",
      updatedAt: "2026-12-01T10:00:00.000Z",
      workingVersion: 0,
    })),
    page: 1,
    limit: 5,
    total: items.length,
    pages: 1,
  };
}

function dialogElement() {
  return document.querySelector("dialog");
}

describe("CommandPalette", () => {
  beforeEach(() => {
    jsonFetcherMock.mockResolvedValue(listResponse([]));
  });

  afterEach(() => {
    setAdminLocale("en");
    pushMock.mockReset();
    jsonFetcherMock.mockReset();
  });

  it("opens from the labelled trigger and lists only the role's destinations", () => {
    render(<CommandPalette role="EDITOR" />);

    fireEvent.click(screen.getByRole("button", { name: /search or jump to/i }));

    expect(dialogElement()).toHaveAttribute("open");
    expect(screen.getByRole("link", { name: "Create Post" })).toHaveAttribute(
      "href",
      "/admin/posts/new",
    );
    expect(screen.queryByRole("link", { name: "Users" })).toBeNull();
  });

  it("filters destinations and navigates to the first match on Enter", () => {
    render(<CommandPalette role="ADMIN" />);

    fireEvent.click(screen.getByRole("button", { name: /search or jump to/i }));
    const input = screen.getByRole("searchbox");
    fireEvent.change(input, { target: { value: "posts" } });

    expect(screen.getAllByRole("link")).toHaveLength(1);
    fireEvent.keyDown(input, { key: "Enter" });

    expect(pushMock).toHaveBeenCalledWith("/admin/posts");
  });

  it("announces when nothing matches", () => {
    render(<CommandPalette role="ADMIN" />);

    fireEvent.click(screen.getByRole("button", { name: /search or jump to/i }));
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "zzz" },
    });

    expect(screen.getByRole("status")).toHaveTextContent("No matches");
  });

  it("opens with Ctrl+K from anywhere on the page", () => {
    render(<CommandPalette role="ADMIN" />);

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });

    expect(dialogElement()).toHaveAttribute("open");
  });

  it("offers no create actions to subscribers", () => {
    render(<CommandPalette role="SUBSCRIBER" />);

    fireEvent.click(screen.getByRole("button", { name: /search or jump to/i }));

    expect(screen.queryByRole("link", { name: "Create Post" })).toBeNull();
  });

  it("finds posts and pages once the term has two characters, and opens the first match on Enter", async () => {
    jsonFetcherMock.mockImplementation(async (url: string) =>
      url.startsWith("/api/post?")
        ? listResponse([{ id: "launch", title: "Launch notes" }])
        : listResponse([]),
    );
    render(<CommandPalette role="EDITOR" />);

    fireEvent.click(screen.getByRole("button", { name: /search or jump to/i }));
    const input = screen.getByRole("searchbox");
    fireEvent.change(input, { target: { value: "la" } });

    expect(
      await screen.findByRole("link", { name: /Launch notes/ }),
    ).toHaveAttribute("href", "/admin/posts/launch");
    fireEvent.keyDown(input, { key: "Enter" });

    expect(pushMock).toHaveBeenCalledWith("/admin/posts/launch");
  });

  it("does not query content for subscribers", () => {
    render(<CommandPalette role="SUBSCRIBER" />);

    fireEvent.click(screen.getByRole("button", { name: /search or jump to/i }));
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "launch" },
    });

    expect(jsonFetcherMock).not.toHaveBeenCalled();
  });
});
