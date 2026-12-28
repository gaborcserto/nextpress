import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createAdminTranslations } from "@/lib/i18n/messages";

import { RecentPosts } from "./RecentPosts";

const { swrState } = vi.hoisted(() => ({
  swrState: { items: [] as unknown[] },
}));

vi.mock("swr", () => ({
  default: () => ({
    data: { items: swrState.items },
    error: undefined,
    isLoading: false,
  }),
}));

const translate = createAdminTranslations("en");

function post(id: string, cover: { url: string; alt: string } | null) {
  return {
    id,
    type: "POST",
    status: "PUBLISHED",
    publishedAt: "2026-04-28T09:00:00.000Z",
    publicationState: "PUBLISHED",
    slug: id,
    title: `Post ${id}`,
    excerpt: null,
    updatedAt: "2026-04-28T09:00:00.000Z",
    workingVersion: 1,
    cover: cover && {
      id: `media-${id}`,
      mime: "image/png",
      width: 1200,
      height: 800,
      ...cover,
    },
  };
}

describe("RecentPosts thumbnails", () => {
  beforeEach(() => {
    swrState.items = [];
  });

  it("loads a library cover through the Admin media route instead of the raw /media path", () => {
    swrState.items = [
      post("one", { url: "/media/cover-one", alt: "Lighthouse" }),
    ];
    render(<RecentPosts authorId="ada" translate={translate} />);

    expect(
      screen.getByRole("img", { name: "Lighthouse" }).getAttribute("src"),
    ).toMatch(/\/api\/media\/cover-one$/);
  });

  it("shows a neutral placeholder, not broken alt text, when the post has no cover", () => {
    swrState.items = [post("two", null)];
    render(<RecentPosts authorId="ada" translate={translate} />);

    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByRole("link", { name: "Post two" })).toBeInTheDocument();
  });

  it("falls back to the placeholder only after the image itself fails to load", () => {
    swrState.items = [
      post("three", { url: "/media/cover-three", alt: "Harbour" }),
    ];
    render(<RecentPosts authorId="ada" translate={translate} />);

    fireEvent.error(screen.getByRole("img", { name: "Harbour" }));

    expect(screen.queryByRole("img", { name: "Harbour" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Post three" }),
    ).toBeInTheDocument();
  });
});
