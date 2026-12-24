import { render, screen, act, fireEvent } from "@testing-library/react";
import { afterEach, describe, it, expect, vi } from "vitest";

import { LocaleProvider } from "@/lib/i18n/client";
import { getMessages } from "@/lib/i18n/messages";

import { getPreviewPosts } from "../actions";
import { Preview } from "./Preview";
import { PreviewPageContent } from "./PreviewPageContent";

import type { PublicHomepage } from "@/lib/content/public-content.server";

import type { PreviewAppearance } from "./PreviewPageContent";

const defaultSectionOrder: PublicHomepage["order"] = [
  "carousel",
  "featured",
  "categories",
  "ticker",
];

vi.mock("../actions", () => ({
  getPreviewPosts: vi.fn(),
  getPreviewDocumentListing: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

const appearance: PreviewAppearance = {
  websiteTemplate: "minimal",
  settings: { accent: "burnt-orange", showSidebar: true },
  siteName: "Site",
  siteDescription: "",
  homepage: {
    carousel: [],
    featured: [],
    latest: [],
    categories: [],
    ticker: [],
    announcement: null,
    order: defaultSectionOrder,
    basePage: null,
    featuredLayout: "lead",
  },
  tagBatch: { tags: [], hasMore: false, total: 0 },
  categoryBatch: { categories: [], hasMore: false, total: 0 },
  postsPerPage: 1,
  listingMode: "PAGINATION",
};

const session = "11111111-1111-4111-8111-111111111111";
const origin = "http://localhost:49101";
const message = {
  type: "nextpress:preview",
  session,
  snapshot: {
    title: "Exact old revision",
    slug: "old",
    content: '{"version":1,"blocks":[]}',
    excerpt: null,
    layout: "STANDARD",
    pageDocument: JSON.stringify({
      version: 1,
      blocks: [
        {
          id: "preview-hero",
          version: 1,
          type: "hero",
          props: {
            title: "Structured page heading",
            description: "Preview block body",
          },
        },
      ],
    }),
  },
};

afterEach(() => {
  vi.mocked(getPreviewPosts).mockReset();
  vi.unstubAllGlobals();
  window.location.hash = "";
});

it("ignores a delayed listing response after switching the tag", async () => {
  type PreviewBatch = Awaited<ReturnType<typeof getPreviewPosts>>;

  let resolveOldBatch = (_batch: PreviewBatch) => {};
  const oldBatch = new Promise<PreviewBatch>((resolve) => {
    resolveOldBatch = resolve;
  });
  const load = vi.mocked(getPreviewPosts);
  load.mockReturnValueOnce(oldBatch).mockResolvedValueOnce({
    posts: [],
    hasMore: false,
    total: 0,
  });
  vi.stubGlobal("opener", window);
  window.location.hash = session;
  render(<Preview adminOrigin={origin} appearance={appearance} />);

  sendLayout("POSTS", "previous");
  sendLayout("POSTS", "updated");
  await act(async () => {
    await Promise.resolve();
    resolveOldBatch({
      posts: [
        {
          title: "Stale archive article",
          slug: "stale",
          summary: "",
          author: null,
          taxonomies: [],
          publishedAt: "2026-01-01T00:00:00Z",
        },
      ],
      hasMore: true,
      total: 1,
    });
  });

  expect(load).toHaveBeenLastCalledWith(1, "updated");
  expect(screen.getByText(getMessages("en")["posts.empty"])).toBeVisible();
  expect(
    screen.queryByRole("link", { name: "Stale archive article" }),
  ).not.toBeInTheDocument();
});

describe("preview boundary", () => {
  it("does not render the old Homepage document body, title or publication date", () => {
    const { container } = render(
      <PreviewPageContent
        adminOrigin={origin}
        appearance={appearance}
        snapshot={{
          ...message.snapshot,
          layout: "HOME",
          publishedAt: "2026-01-01T00:00:00Z",
          content: JSON.stringify({
            version: 1,
            blocks: [
              { type: "paragraph", children: [{ text: "Preview body" }] },
            ],
          }),
          pageDocument: null,
        }}
      />,
    );

    expect(screen.queryByText("Preview body")).not.toBeInTheDocument();
    expect(screen.queryByText(message.snapshot.title)).not.toBeInTheDocument();
    expect(
      container.querySelector("time, article header"),
    ).not.toBeInTheDocument();
  });

  it("omits empty HOME content and page metadata", () => {
    const { container } = render(
      <PreviewPageContent
        adminOrigin={origin}
        appearance={appearance}
        snapshot={{
          ...message.snapshot,
          layout: "HOME",
          publishedAt: "2026-01-01T00:00:00Z",
          pageDocument: JSON.stringify({ version: 1, blocks: [] }),
        }}
      />,
    );

    expect(screen.queryByText(message.snapshot.title)).not.toBeInTheDocument();
    expect(container.querySelector("time")).not.toBeInTheDocument();
    expect(container.querySelector("[data-home] h1")?.tagName).toBe("H1");
  });
  it.each(["en", "hu"] as const)(
    "renders the Homepage without a body of its own for %s",
    (locale) => {
      vi.stubGlobal("opener", window);
      window.location.hash = session;
      const { container } = render(
        <LocaleProvider locale={locale}>
          <Preview adminOrigin={origin} appearance={appearance} />
        </LocaleProvider>,
      );
      sendLayout("HOME");
      expect(container.querySelector("[data-home]")).not.toHaveTextContent(
        "Exact old revision",
      );
      expect(
        screen.queryByText("Structured page heading"),
      ).not.toBeInTheDocument();
    },
  );
  it.each([
    [
      "en",
      "Waiting for authenticated preview. Open Live Preview from the editor.",
    ],
    [
      "hu",
      "Várakozás a hitelesített előnézetre. Nyisd meg az élő előnézetet a szerkesztőből.",
    ],
  ] as const)("localizes the waiting status in %s", (locale, message) => {
    render(
      <LocaleProvider locale={locale}>
        <Preview adminOrigin={origin} appearance={appearance} />
      </LocaleProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent(message);
  });

  it("accepts only the configured host, session and validated snapshot", () => {
    vi.stubGlobal("opener", window);
    window.location.hash = session;
    render(<Preview adminOrigin={origin} appearance={appearance} />);

    function deliver(
      data: unknown,
      sender = origin,
      source: Window | null = window,
    ) {
      act(() =>
        window.dispatchEvent(
          new MessageEvent("message", { origin: sender, source, data }),
        ),
      );
    }

    deliver(message, "https://attacker.invalid");
    deliver(message, origin, null);
    deliver({ ...message, session: "22222222-2222-4222-8222-222222222222" });
    deliver({ ...message, snapshot: { title: "Invalid" } });
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    deliver(message);
    expect(
      screen.getByRole("heading", { name: "Exact old revision" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Structured page heading" }),
    ).toBeVisible();
    expect(screen.getByText("Preview block body")).toBeVisible();
  });
});

function sendLayout(layout: string, listingTagSlug?: string) {
  act(() =>
    window.dispatchEvent(
      new MessageEvent("message", {
        origin,
        source: window,
        data: {
          ...message,
          snapshot: { ...message.snapshot, layout, listingTagSlug },
        },
      }),
    ),
  );
}

it("switches between managed Home and the localized Gallery empty state", () => {
  vi.stubGlobal("opener", window);
  window.location.hash = session;
  render(
    <LocaleProvider locale="hu">
      <Preview adminOrigin={origin} appearance={appearance} />
    </LocaleProvider>,
  );

  sendLayout("HOME");
  expect(
    screen.queryByRole("heading", { name: message.snapshot.title }),
  ).not.toBeInTheDocument();
  const emptyGallery = getMessages("hu")["pages.galleryEmpty"];
  expect(screen.queryByText(emptyGallery)).not.toBeInTheDocument();

  sendLayout("GALLERY");
  expect(screen.getByText(emptyGallery)).toBeVisible();
  expect(getPreviewPosts).not.toHaveBeenCalled();
});

it("paginates a filtered Posts preview without leaving the preview session", async () => {
  const load = vi.mocked(getPreviewPosts);
  load.mockImplementation(async (page) => ({
    posts: [
      {
        title: `Published article ${page}`,
        slug: `article-${page}`,
        summary: "",
        author: null,
        taxonomies: [],
        publishedAt: "2026-01-01T00:00:00Z",
      },
    ],
    hasMore: page === 1,
    total: 2,
  }));
  vi.stubGlobal("opener", window);
  window.location.hash = session;
  render(<Preview adminOrigin={origin} appearance={appearance} />);

  sendLayout("POSTS", "news");
  expect(
    await screen.findByRole("link", { name: "Published article 1" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Next page" }));

  expect(
    await screen.findByRole("link", { name: "Published article 2" }),
  ).toBeVisible();
  expect(load).toHaveBeenLastCalledWith(2, "news");
  expect(window.location.hash).toBe(`#${session}`);

  sendLayout("POSTS");
  expect(
    await screen.findByRole("link", { name: "Published article 1" }),
  ).toBeVisible();
  expect(load).toHaveBeenLastCalledWith(1, null);
});
