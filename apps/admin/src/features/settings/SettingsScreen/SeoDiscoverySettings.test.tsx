import {
  DEFAULT_DISCOVERY_SETTINGS,
  type DiscoverySettings,
} from "@nextpress/shared/discovery-settings";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SeoDiscoverySettings } from "./SeoDiscoverySettings";
import {
  useDiscoverySettings,
  type DiscoveryState,
} from "./useDiscoverySettings";

const { jsonFetcher } = vi.hoisted(() => ({ jsonFetcher: vi.fn() }));
vi.mock("@/lib/api", () => ({ jsonFetcher }));

function discoveryState(
  draft: DiscoverySettings,
  overrides: {
    permitted?: boolean;
    origin?: string | null;
    patch?: DiscoveryState["patch"];
  } = {},
): DiscoveryState {
  const permitted = overrides.permitted ?? true;

  return {
    draft,
    view: {
      settings: draft,
      deployment: { searchEngineIndexingPermitted: permitted },
      effective: {
        searchEngineIndexing: permitted && draft.searchEngineIndexing,
        rssFeed: draft.rssEnabled,
        rssFooterLink: draft.rssEnabled && draft.rssFooterIcon,
      },
      publicOrigin:
        overrides.origin === undefined
          ? "https://news.example"
          : overrides.origin,
    },
    dirty: false,
    pending: false,
    loadFailed: false,
    patch: overrides.patch ?? vi.fn(),
    retry: vi.fn(),
    save: vi.fn(async () => true),
  };
}

describe("SeoDiscoverySettings", () => {
  it("keeps indexing locked and explains the restriction when the deployment forbids it", () => {
    render(
      <SeoDiscoverySettings
        discovery={discoveryState(DEFAULT_DISCOVERY_SETTINGS, {
          permitted: false,
        })}
      />,
    );

    expect(
      screen.getByRole("checkbox", { name: "Allow search engine indexing" }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        "This deployment restricts indexing. Administrators cannot override the restriction here.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Restricted by deployment/)).toBeInTheDocument();
  });

  it("disables the dependent RSS controls while keeping their saved values visible", () => {
    render(
      <SeoDiscoverySettings
        discovery={discoveryState({
          ...DEFAULT_DISCOVERY_SETTINGS,
          rssEnabled: false,
          rssPostLimit: 35,
          rssContentMode: "full",
          rssFooterIcon: true,
        })}
      />,
    );

    expect(
      screen.getByRole("spinbutton", { name: "Number of posts" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("spinbutton", { name: "Number of posts" }),
    ).toHaveValue(35);
    expect(
      screen.getByRole("checkbox", { name: "Show RSS icon in footer" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Full content" })).toBeDisabled();
  });

  it("reports the feed as unavailable and disables its actions when RSS is off", () => {
    render(
      <SeoDiscoverySettings
        discovery={discoveryState({
          ...DEFAULT_DISCOVERY_SETTINGS,
          rssEnabled: false,
        })}
      />,
    );

    expect(
      screen.getByText("Unavailable while the RSS feed is disabled."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open RSS feed address" }),
    ).toBeDisabled();
  });

  it("copies the full sitemap address when the canonical origin is configured", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    render(
      <SeoDiscoverySettings
        discovery={discoveryState(DEFAULT_DISCOVERY_SETTINGS)}
      />,
    );

    expect(screen.getAllByTestId("discovery-url")[0]).toHaveTextContent(
      "https://news.example/sitemap.xml",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Copy XML sitemap URL" }),
    );

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        "https://news.example/sitemap.xml",
      ),
    );
    vi.unstubAllGlobals();
  });

  it("keeps copy and open disabled and says why when SITE_URL is not configured", () => {
    render(
      <SeoDiscoverySettings
        discovery={discoveryState(DEFAULT_DISCOVERY_SETTINGS, { origin: null })}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Copy XML sitemap URL" }),
    ).toBeDisabled();
    expect(
      screen.getAllByText(/Set SITE_URL to show full addresses/),
    ).not.toHaveLength(0);
  });

  it("shows an inline error for a post count outside the allowed range", () => {
    render(
      <SeoDiscoverySettings
        discovery={discoveryState({
          ...DEFAULT_DISCOVERY_SETTINGS,
          rssPostLimit: 150,
        })}
      />,
    );

    expect(
      screen.getByRole("spinbutton", { name: "Number of posts" }),
    ).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByText("Enter a whole number from 1 to 100."),
    ).toBeInTheDocument();
  });

  it("switches the feed off through the page's draft, not a panel-level save", () => {
    const patch = vi.fn();
    render(
      <SeoDiscoverySettings
        discovery={discoveryState(DEFAULT_DISCOVERY_SETTINGS, { patch })}
      />,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: "Enable RSS feed" }));

    expect(patch).toHaveBeenCalledWith({ rssEnabled: false });
    expect(
      screen.queryByRole("button", { name: "Save changes" }),
    ).not.toBeInTheDocument();
  });
});

describe("useDiscoverySettings", () => {
  beforeEach(() => {
    jsonFetcher.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  function Harness() {
    const discovery = useDiscoverySettings();

    return (
      <>
        <button
          type="button"
          onClick={() => discovery.patch({ rssPostLimit: 0 })}
        >
          Invalid
        </button>
        <button
          type="button"
          onClick={() => discovery.patch({ rssPostLimit: 10 })}
        >
          Ten posts
        </button>
        <button type="button" onClick={() => void discovery.save()}>
          Save draft
        </button>
        <span data-testid="dirty">{String(discovery.dirty)}</span>
      </>
    );
  }

  it("loads the stored settings, tracks unsaved edits and stores the draft through its endpoint", async () => {
    const loaded = {
      settings: DEFAULT_DISCOVERY_SETTINGS,
      deployment: { searchEngineIndexingPermitted: true },
      effective: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
      publicOrigin: "https://news.example",
    };
    jsonFetcher.mockResolvedValueOnce(loaded);

    render(<Harness />);
    await waitFor(() =>
      expect(screen.getByTestId("dirty")).toHaveTextContent("false"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Ten posts" }));
    await waitFor(() =>
      expect(screen.getByTestId("dirty")).toHaveTextContent("true"),
    );

    jsonFetcher.mockResolvedValueOnce({
      ...loaded,
      settings: { ...DEFAULT_DISCOVERY_SETTINGS, rssPostLimit: 10 },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() =>
      expect(screen.getByTestId("dirty")).toHaveTextContent("false"),
    );
    expect(jsonFetcher).toHaveBeenLastCalledWith(
      "/api/admin/settings/discovery",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({
          ...DEFAULT_DISCOVERY_SETTINGS,
          rssPostLimit: 10,
        }),
      }),
    );
  });

  it("never sends an invalid draft to the server", async () => {
    jsonFetcher.mockResolvedValueOnce({
      settings: DEFAULT_DISCOVERY_SETTINGS,
      deployment: { searchEngineIndexingPermitted: true },
      effective: {
        searchEngineIndexing: true,
        rssFeed: true,
        rssFooterLink: false,
      },
      publicOrigin: null,
    });

    render(<Harness />);
    await waitFor(() =>
      expect(screen.getByTestId("dirty")).toHaveTextContent("false"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Invalid" }));
    await waitFor(() =>
      expect(screen.getByTestId("dirty")).toHaveTextContent("true"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(jsonFetcher).toHaveBeenCalledTimes(1);
  });
});
