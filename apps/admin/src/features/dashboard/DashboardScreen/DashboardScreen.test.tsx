import { fireEvent, render, screen, within } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, expect, it, vi } from "vitest";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import DashboardScreen from "./DashboardScreen";

import type { DashboardSummary } from "@nextpress/shared/api-contracts";

const empty: DashboardSummary = {
  posts: { total: 0, published: 0 },
  pages: { total: 0, published: 0 },
  drafts: 0,
  scheduled: 0,
  missingPublicationDate: 0,
  recentContent: [],
  recentDrafts: [],
  scheduledContent: [],
  contentHealth: { postsWithoutCover: 0, imagesWithoutAlt: 0 },
};

const emptyMedia = Response.json({ items: [], hasMore: false });

function stubApi(summary: Response | Promise<Response>, media = emptyMedia) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.startsWith("/api/media/library")) {
        return Promise.resolve(media.clone());
      }

      return Promise.resolve(summary);
    }),
  );
}

function renderDashboard(role: "AUTHOR" | "SUBSCRIBER" = "AUTHOR") {
  const cache = new Map();

  return render(
    <SWRConfig value={{ provider: () => cache }}>
      <DashboardScreen account={{ id: "account", name: "Jo", role }} />
    </SWRConfig>,
  );
}

afterEach(() => {
  document.cookie = "admin-locale=en; Path=/";
  vi.unstubAllGlobals();
  push.mockReset();
});

it("summarises content, upcoming publication and drafts with links into the editors", async () => {
  stubApi(
    Response.json({
      ...empty,
      posts: { total: 3, published: 2 },
      pages: { total: 1, published: 0 },
      drafts: 1,
      scheduled: 1,
      recentContent: [
        {
          id: "post-id",
          title: "Editorial notes",
          type: "POST",
          updatedAt: "2026-11-21T09:00:00Z",
          authorName: "Jo",
          authorImage: null,
          publicationState: "DRAFT",
        },
      ],
      recentDrafts: [
        {
          id: "post-id",
          title: "Editorial notes",
          type: "POST",
          updatedAt: "2026-11-21T09:00:00Z",
          authorName: "Jo",
          authorImage: null,
          publicationState: "DRAFT",
        },
      ],
      scheduledContent: [
        {
          id: "page-id",
          title: "Launch",
          type: "PAGE",
          publishedAt: "2026-12-21T09:00:00Z",
        },
      ],
      contentHealth: { postsWithoutCover: 2, imagesWithoutAlt: 1 },
    }),
  );
  renderDashboard();

  expect(
    await screen.findByRole("heading", { level: 1, name: /, Jo/ }),
  ).toBeVisible();
  const content = screen.getByRole("region", { name: "Content" });
  expect(within(content).getByRole("link", { name: /Posts/ })).toHaveAttribute(
    "href",
    "/admin/posts",
  );
  expect(within(content).getByRole("link", { name: /Drafts/ })).toHaveAttribute(
    "href",
    "/admin/posts?status=DRAFT",
  );
  expect(
    within(content).getByRole("link", { name: /Scheduled/ }),
  ).toHaveAttribute("href", "/admin/posts?status=SCHEDULED");
  expect(
    within(content).getByRole("img", {
      name: "2 published, 1 draft, 1 scheduled",
    }),
  ).toBeInTheDocument();

  const upNext = screen.getByRole("region", { name: "Up next" });
  expect(within(upNext).getByRole("link", { name: /Launch/ })).toHaveAttribute(
    "href",
    "/admin/pages/page-id",
  );
  expect(
    within(upNext).getByText("December 21, 2026, 09:00", { exact: false }),
  ).toBeInTheDocument();
  expect(
    within(upNext).getByRole("link", { name: "View scheduled" }),
  ).toHaveAttribute("href", "/admin/pages?status=SCHEDULED");

  const continueEditing = screen.getByRole("region", {
    name: "Continue editing",
  });
  expect(
    within(continueEditing).getByRole("link", {
      name: /Editorial notes.*Post draft/,
    }),
  ).toHaveAttribute("href", "/admin/posts/post-id");
  expect(
    within(continueEditing).getByRole("link", { name: "All 1 draft" }),
  ).toHaveAttribute("href", "/admin/posts?status=DRAFT");

  const recent = screen.getByRole("region", { name: "Recently updated" });
  expect(
    within(recent).getByRole("link", { name: "Editorial notes" }),
  ).toHaveAttribute("href", "/admin/posts/post-id");
  expect(
    within(recent).getByRole("img", { name: "Jo avatar" }),
  ).toHaveTextContent("J");

  const health = screen.getByRole("region", { name: "Content health" });
  const imageRow = within(health)
    .getByText("Images without alt text", { exact: false })
    .closest("li");
  const coverRow = within(health)
    .getByText("Posts without a cover image", { exact: false })
    .closest("li");
  expect(imageRow).toHaveTextContent("1");
  expect(
    within(imageRow!).getByRole("link", { name: /Review/ }),
  ).toHaveAttribute("href", "/admin/media");
  expect(coverRow).toHaveTextContent("2");
  expect(
    within(coverRow!).getByRole("link", { name: /Review/ }),
  ).toHaveAttribute("href", "/admin/posts");
});

it("offers the quick actions and omits the health rows that have nothing to review", async () => {
  stubApi(Response.json(empty));
  renderDashboard();

  expect(await screen.findByRole("link", { name: "New post" })).toHaveAttribute(
    "href",
    "/admin/posts/new",
  );
  expect(screen.getByRole("link", { name: "New page" })).toHaveAttribute(
    "href",
    "/admin/pages/new",
  );
  expect(screen.getByRole("link", { name: "Upload media" })).toHaveAttribute(
    "href",
    "/admin/media",
  );
  expect(screen.getByText("Nothing needs review.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Create" })).toBeNull();
});

it("omits the editorial actions and skips the request for a subscriber", () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  renderDashboard("SUBSCRIBER");

  expect(screen.queryByRole("link", { name: "New post" })).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

it("announces loading while the summary request is pending", () => {
  stubApi(new Promise<Response>(() => {}));
  renderDashboard();

  expect(
    screen
      .getAllByRole("status")
      .some((status) =>
        status.textContent?.includes("Loading the editorial dashboard…"),
      ),
  ).toBe(true);
  expect(
    screen.queryByText("No upcoming publications."),
  ).not.toBeInTheDocument();
});

it("recovers from a failed request and displays empty collections", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ error: "Unexpected error" }, { status: 500 }),
    )
    .mockResolvedValueOnce(Response.json(empty))
    .mockResolvedValue(emptyMedia);
  vi.stubGlobal("fetch", fetch);
  renderDashboard();

  const retry = await screen.findByRole("button", { name: "Retry" });
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Unable to load the editorial dashboard.",
  );
  fireEvent.click(retry);

  expect(await screen.findByText("Nothing is scheduled.")).toBeVisible();
  expect(screen.getByText("No content to show yet.")).toBeVisible();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("keeps the rest of the dashboard when recent media cannot be loaded", async () => {
  stubApi(
    Response.json(empty),
    Response.json({ error: "Unexpected error" }, { status: 500 }),
  );
  renderDashboard();

  expect(await screen.findByText("Unable to load recent media.")).toBeVisible();
  expect(screen.getByRole("region", { name: "Content" })).toBeVisible();
});

it("localizes dashboard sections, actions and empty states in Hungarian", async () => {
  document.cookie = "admin-locale=hu; Path=/";
  stubApi(Response.json(empty));
  renderDashboard();

  expect(await screen.findByRole("region", { name: "Tartalom" })).toBeVisible();
  expect(
    screen.getByRole("region", { name: "Nemrég módosítva" }),
  ).toHaveTextContent("Még nincs megjeleníthető tartalom.");
  expect(screen.getByRole("region", { name: "Következő" })).toHaveTextContent(
    "Nincs ütemezett közzététel.",
  );
  expect(screen.getByRole("link", { name: "Új bejegyzés" })).toBeVisible();
});

it.each([
  [
    "en",
    "No author",
    "Media",
    "All 1 draft",
    "View scheduled",
    "Open Media Library",
    "Review",
  ],
  [
    "hu",
    "Nincs szerz\u0151",
    "M\u00e9dia",
    "Mind az 1 v\u00e1zlat",
    "\u00dctemezettek megtekint\u00e9se",
    "M\u00e9diat\u00e1r megnyit\u00e1sa",
    "\u00c1ttekint\u00e9s",
  ],
])(
  "renders dashboard actions and unknown authors in %s",
  async (
    locale,
    authorLabel,
    mediaTitle,
    draftsLabel,
    scheduledLabel,
    mediaLabel,
    reviewLabel,
  ) => {
    document.cookie = `admin-locale=${locale}; Path=/`;
    const item = {
      id: "unknown",
      title: "Unknown",
      type: "POST",
      updatedAt: "2026-11-21T09:00:00Z",
      authorName: null,
      authorImage: null,
      publicationState: "DRAFT",
    };
    stubApi(
      Response.json({
        ...empty,
        drafts: 1,
        recentContent: [item],
        recentDrafts: [item],
        contentHealth: { postsWithoutCover: 1, imagesWithoutAlt: 0 },
      }),
    );
    renderDashboard();
    const avatar = await screen.findByRole("img", { name: authorLabel });
    expect(avatar).toHaveTextContent("?");
    expect(avatar).toHaveClass("admin-avatar", "size-9");
    const media = screen.getByRole("region", { name: mediaTitle });
    expect(media.querySelectorAll('[aria-hidden="true"]')).toHaveLength(4);

    for (const label of [
      draftsLabel,
      scheduledLabel,
      mediaLabel,
      reviewLabel,
    ]) {
      const link = screen.getByRole("link", { name: label });
      expect(link).toHaveTextContent(label);
      expect(link).not.toHaveTextContent("\u2192");
      expect(link.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument();
    }
  },
);

it("shows each author as a photo, as initials, or as the missing-author fallback", async () => {
  stubApi(
    Response.json({
      ...empty,
      recentContent: [
        {
          id: "photo-post",
          title: "Photo post",
          type: "POST",
          updatedAt: "2026-11-21T09:00:00Z",
          authorName: "Ada Lovelace",
          authorImage: "https://images.example.test/ada.png",
          publicationState: "DRAFT",
        },
        {
          id: "initials-page",
          title: "Initials page",
          type: "PAGE",
          updatedAt: "2026-11-21T08:00:00Z",
          authorName: "Grace Hopper",
          authorImage: null,
          publicationState: "DRAFT",
        },
        {
          id: "orphan-post",
          title: "Orphan post",
          type: "POST",
          updatedAt: "2026-11-21T07:00:00Z",
          authorName: null,
          authorImage: null,
          publicationState: "DRAFT",
        },
      ],
    }),
  );
  renderDashboard();

  const photo = await screen.findByRole("img", { name: "Ada Lovelace avatar" });
  expect(photo.querySelector("img")).toHaveAttribute(
    "src",
    "https://images.example.test/ada.png",
  );

  const initials = screen.getByRole("img", { name: "Grace Hopper avatar" });
  expect(initials.querySelector("img")).toBeNull();
  expect(initials).toHaveTextContent("GH");

  const missing = screen.getByRole("img", { name: "No author" });
  expect(missing.querySelector("img")).toBeNull();
  expect(missing).toHaveTextContent("?");
});
