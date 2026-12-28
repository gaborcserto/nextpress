import { APPEARANCE_CATALOG, DEFAULT_APPEARANCE } from "@nextpress/shared";
import { OAUTH_PROVIDERS } from "@nextpress/shared/oauth-providers";
import { DEFAULT_SITE_DATE_TIME } from "@nextpress/shared/site-date-time";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { normalizeSettingsForm } from "../admin-settings";
import SettingsScreen from "./SettingsScreen";

import type { SettingsScreenState } from "./SettingsScreen.types";

const { useSettingsScreen, jsonFetcher, panels } = vi.hoisted(() => ({
  useSettingsScreen:
    vi.fn<typeof import("./SettingsScreen.hooks").useSettingsScreen>(),
  jsonFetcher: vi.fn(),
  // Whether the announcement and discovery drafts have loaded; tests switch it to simulate a pending load.
  panels: { loaded: true },
}));
vi.mock("./SettingsScreen.hooks", () => ({ useSettingsScreen }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/api", () => ({ jsonFetcher }));
// The announcement loads through its own endpoint; it is covered in AnnouncementSettings.test.tsx.
vi.mock("./AnnouncementSettings", () => ({ AnnouncementSettings: () => null }));
vi.mock("./useAnnouncementSettings", () => ({
  useAnnouncementSettings: () => ({
    draft: panels.loaded
      ? {
          enabled: false,
          text: "",
          linkLabel: "",
          linkUrl: "",
          dismissible: true,
        }
      : null,
    dirty: false,
    pending: false,
    loadFailed: false,
    patch: vi.fn(),
    retry: vi.fn(),
    save: vi.fn(async () => true),
  }),
}));

// The discovery settings load through their own endpoint; SeoDiscoverySettings.test.tsx covers them.
vi.mock("./useDiscoverySettings", () => ({
  useDiscoverySettings: () => ({
    draft: panels.loaded
      ? {
          searchEngineIndexing: true,
          rssEnabled: true,
          rssPostLimit: 20,
          rssContentMode: "summary",
          rssFooterIcon: false,
        }
      : null,
    view: null,
    dirty: false,
    pending: false,
    loadFailed: false,
    patch: vi.fn(),
    retry: vi.fn(),
    save: vi.fn(async () => true),
  }),
}));

function openOAuthPanel() {
  fireEvent.click(screen.getByText("OAuth providers", { selector: "span" }));
}

function mockLoadedSettings(overrides: Partial<SettingsScreenState> = {}) {
  useSettingsScreen.mockReturnValue({
    form: normalizeSettingsForm(undefined, "SUBSCRIBER"),
    savedDateTime: DEFAULT_SITE_DATE_TIME,
    dirty: false,
    setForm: vi.fn(),
    loaded: true,
    loadError: null,
    retry: vi.fn(),
    loading: false,
    saving: false,
    error: null,
    save: vi.fn(),
    ...overrides,
  });
}

describe("SettingsScreen", () => {
  beforeEach(() => {
    useSettingsScreen.mockReset();
    jsonFetcher.mockReset();
    panels.loaded = true;
    document.cookie = "admin-locale=en; Path=/";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.replaceState(null, "", window.location.pathname);
  });

  it("shows every settings panel on one page with no tab strip, localized to Hungarian", () => {
    document.cookie = "admin-locale=hu; Path=/";
    mockLoadedSettings();

    render(<SettingsScreen />);

    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getByText("Közzététel")).toBeVisible();
    expect(screen.getByText("Fiók alapértelmezései")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Módosítások mentése" }),
    ).toBeVisible();
    expect(screen.getByText("Webhely adatai")).toBeVisible();
  });

  it("blocks editing on an invalid provider list and recovers after retry", async () => {
    const hooks = await vi.importActual<
      typeof import("./SettingsScreen.hooks")
    >("./SettingsScreen.hooks");
    useSettingsScreen.mockImplementation(hooks.useSettingsScreen);
    const settings = {
      ...normalizeSettingsForm(undefined, "SUBSCRIBER"),
      siteName: "NextPress",
    };
    jsonFetcher.mockResolvedValueOnce(settings);

    render(<SettingsScreen />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load settings. Please try again.",
    );
    expect(
      screen.queryByRole("button", { name: "Save changes" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Site name")).not.toBeInTheDocument();

    jsonFetcher.mockResolvedValueOnce({
      ...settings,
      oauthProviders: OAUTH_PROVIDERS.map((provider) => ({
        provider,
        enabled: false,
        clientId: "",
        hasClientId: false,
        hasClientSecret: false,
        operational: false,
      })),
    });

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    const save = await screen.findByRole("button", { name: "Save changes" });
    // Loaded values that match the saved baseline do not enable Save.
    expect(save).toBeDisabled();
    const siteName = screen.getByLabelText("Site name");
    expect(siteName).toHaveValue("NextPress");
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();

    fireEvent.change(siteName, { target: { value: "Edited name" } });
    expect(screen.getByText("Unsaved changes")).toBeVisible();
    expect(save).toBeEnabled();

    fireEvent.change(siteName, { target: { value: "NextPress" } });
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
    expect(save).toBeDisabled();
  });

  it("keeps the legacy section anchors on panels of the single page", () => {
    window.history.replaceState(
      null,
      "",
      "/admin/settings#settings-appearance",
    );
    mockLoadedSettings();

    render(<SettingsScreen />);

    expect(document.getElementById("settings-appearance")).toBeInTheDocument();
    expect(document.getElementById("settings-general")).toBeInTheDocument();
    expect(document.getElementById("settings-publishing")).toBeInTheDocument();
    expect(
      document.getElementById("settings-authentication"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeVisible();
    expect(document.querySelectorAll("form")).toHaveLength(1);
  });

  it("collapses the OAuth providers accordion by default and expands providers inside it", () => {
    mockLoadedSettings({
      form: normalizeSettingsForm(
        {
          oauthProviders: [
            {
              provider: "github",
              enabled: true,
              clientId: "",
              hasClientId: false,
              hasClientSecret: false,
              operational: false,
            },
          ],
        },
        "SUBSCRIBER",
      ),
    });

    render(<SettingsScreen />);

    const oauth = screen
      .getByText("OAuth providers", { selector: "span" })
      .closest("details");
    expect(oauth).not.toHaveAttribute("open");
    expect(screen.getByText("1 of 1 enabled")).toBeInTheDocument();

    openOAuthPanel();
    expect(oauth).toHaveAttribute("open");

    const github = screen
      .getByText("GitHub", { exact: true })
      .closest("details");
    expect(github).not.toHaveAttribute("open");
    fireEvent.click(screen.getByText("GitHub", { exact: true }));
    expect(github).toHaveAttribute("open");
    expect(
      screen.getByRole("textbox", { name: "github client ID" }),
    ).toBeVisible();
  });

  it("keeps unsaved provider values while the OAuth accordion is collapsed", () => {
    mockLoadedSettings({
      form: normalizeSettingsForm(
        {
          oauthProviders: [
            {
              provider: "github",
              enabled: true,
              clientId: "",
              hasClientId: false,
              hasClientSecret: false,
              operational: false,
            },
          ],
        },
        "SUBSCRIBER",
      ),
    });

    render(<SettingsScreen />);

    openOAuthPanel();
    fireEvent.click(screen.getByText("GitHub", { exact: true }));
    const secret = screen.getByLabelText("github new secret");
    fireEvent.change(secret, { target: { value: "unsaved" } });

    fireEvent.click(screen.getByText("GitHub", { exact: true }));
    openOAuthPanel();
    openOAuthPanel();

    expect(screen.getByLabelText("github new secret")).toHaveValue("unsaved");
  });

  it("names provider controls and disables them during save", () => {
    mockLoadedSettings({
      form: normalizeSettingsForm(
        {
          oauthProviders: [
            {
              provider: "github",
              enabled: true,
              clientId: "",
              hasClientId: false,
              hasClientSecret: false,
              operational: false,
            },
          ],
        },
        "SUBSCRIBER",
      ),
      saving: true,
    });

    render(<SettingsScreen />);

    openOAuthPanel();
    fireEvent.click(screen.getByText("GitHub", { exact: true }));
    expect(
      screen.getByRole("checkbox", { name: "Enable github" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("textbox", { name: "github client ID" }),
    ).toBeDisabled();
    expect(screen.getByLabelText("github new secret")).toBeDisabled();
  });

  it("keeps a submitted secret after failure and clears it on a successful retry", async () => {
    const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    mockLoadedSettings({
      form: normalizeSettingsForm(
        {
          siteName: "NextPress",
          oauthProviders: [
            {
              provider: "github",
              enabled: true,
              clientId: "example-client",
              hasClientId: true,
              hasClientSecret: true,
              operational: true,
            },
          ],
        },
        "SUBSCRIBER",
      ),
      save,
    });

    render(<SettingsScreen />);

    openOAuthPanel();
    const provider = screen.getByText("GitHub", { exact: true });
    fireEvent.click(provider);
    const secret = screen.getByLabelText("github new secret");
    expect(secret).toHaveValue("");
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();

    fireEvent.change(secret, { target: { value: "replacement" } });
    fireEvent.click(provider);
    const saveButton = screen.getByRole("button", {
      name: "Save changes",
    });
    await act(async () => {
      fireEvent.click(saveButton);
    });

    expect(save).toHaveBeenCalledExactlyOnceWith(
      {
        github: { clientSecret: "replacement" },
      },
      undefined,
    );
    expect(secret).toHaveValue("replacement");

    await act(async () => {
      fireEvent.click(saveButton);
    });

    expect(secret).toHaveValue("");
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("exposes bounded public listing mode and batch controls", () => {
    mockLoadedSettings();

    render(<SettingsScreen />);

    expect(screen.getByRole("combobox", { name: "Listing mode" })).toHaveValue(
      "PAGINATION",
    );
    expect(screen.getByRole("option", { name: "Load more" })).toHaveValue(
      "LOAD_MORE",
    );
    expect(
      screen.getByRole("spinbutton", { name: "Posts per page / batch" }),
    ).toHaveAttribute("min", "1");
    expect(
      screen.getByRole("spinbutton", { name: "Posts per page / batch" }),
    ).toHaveAttribute("max", "50");
  });

  it("shows inline feedback for an invalid batch size", () => {
    const form = normalizeSettingsForm(undefined, "SUBSCRIBER");
    form.siteName = "NextPress";
    form.postsPerPage = 51;
    const save = vi.fn();
    mockLoadedSettings({ form, save });

    render(<SettingsScreen />);

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(save).not.toHaveBeenCalled();
    expect(
      screen.getByRole("spinbutton", { name: "Posts per page / batch" }),
    ).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a whole number from 1 to 50.",
    );
  });

  it("saves a template switch made in Website appearance from the page Save action", async () => {
    const save = vi.fn().mockResolvedValue(true);
    jsonFetcher.mockImplementation(async (url: string) =>
      url.endsWith("/catalog")
        ? APPEARANCE_CATALOG
        : { ...DEFAULT_APPEARANCE, websiteTemplate: "magazine" },
    );
    mockLoadedSettings({
      form: normalizeSettingsForm({ siteName: "NextPress" }, "SUBSCRIBER"),
      save,
    });

    render(<SettingsScreen />);

    fireEvent.change(
      await screen.findByRole("combobox", { name: "Website template" }),
      { target: { value: "minimal" } },
    );
    await act(async () => {});

    expect(
      screen.getByRole("combobox", { name: "Website template" }),
    ).toHaveValue("minimal");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    });

    expect(save).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ websiteTemplate: "minimal" }),
    );
  });

  it("keeps Save changes disabled until the discovery and announcement settings load", () => {
    panels.loaded = false;
    mockLoadedSettings();

    render(<SettingsScreen />);

    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });
});
