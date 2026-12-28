import { DEFAULT_HOMEPAGE_SETTINGS } from "@nextpress/shared/homepage-settings";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { privateDraftFixture } from "@/features/content/private-drafts/private-draft.fixtures";

import { HomepageEditor, type HomepageEditorProps } from "./HomepageEditor";

import type { PageFormValues } from "@/features/content/editor/contracts";

const { jsonFetcher } = vi.hoisted(() => ({ jsonFetcher: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api", () => ({
  jsonFetcher,
  apiFetch: vi.fn(),
}));
vi.mock("@/ui/components", async () => ({
  ...(await vi.importActual<typeof import("@/ui/components")>(
    "@/ui/components",
  )),
  EMPTY_SLATE_VALUE: [{ type: "paragraph", children: [{ text: "" }] }],
  SlateEditor: () => null,
}));
vi.mock("@/features/homepage/useWebsiteTemplate", () => ({
  useWebsiteTemplate: () => ({ status: "ready", template: "magazine" }),
}));
vi.mock("@/features/homepage/useDraftHomepage", () => ({
  useDraftHomepage: () => null,
}));

const initial: PageFormValues = {
  type: "HOME",
  status: "PUBLISHED",
  slug: "home",
  title: "Homepage",
  content: [{ type: "paragraph", children: [{ text: "" }] }],
  tags: [],
  parentId: null,
  inHeaderMenu: false,
  inFooterMenu: false,
  homepageComposition: DEFAULT_HOMEPAGE_SETTINGS,
} as PageFormValues;

function renderEditor(
  values: PageFormValues = initial,
  save: HomepageEditorProps["onSubmitAction"] = vi.fn(async () => true),
) {
  return render(
    <HomepageEditor
      contentId="home-1"
      initial={values}
      onSubmitAction={save}
    />,
  );
}

/** The section's visibility button: "Show … on the homepage" when hidden, "Hide … from the homepage" when shown. */
function visibilityName(section: string) {
  return new RegExp(`^(Show|Hide) ${section} (on|from) the homepage$`);
}

function visibilityButton(section: string) {
  return screen.getByRole("button", { name: visibilityName(section) });
}

describe("HomepageEditor", () => {
  beforeEach(() => {
    jsonFetcher.mockReset();
    jsonFetcher.mockResolvedValue({ items: [] });
  });

  it("lists the base content first, then one row per section in the configured order", () => {
    renderEditor();

    // Document order of the headings: the base content panel, then each section row.
    const names = screen
      .getAllByRole("heading")
      .map((heading) => heading.textContent);

    const base = names.indexOf("Base content");
    const carousel = names.indexOf("Featured carousel");
    const featured = names.indexOf("Featured stories");
    const categories = names.indexOf("Category sections");
    const ticker = names.indexOf("Headlines ticker");

    expect(base).toBeGreaterThanOrEqual(0);
    expect(base).toBeLessThan(carousel);
    expect(carousel).toBeLessThan(featured);
    expect(featured).toBeLessThan(categories);
    expect(categories).toBeLessThan(ticker);
  });

  it("keeps the base content and section settings editable while a private draft is open", async () => {
    jsonFetcher.mockResolvedValue({
      items: [{ id: "about", title: "About us" }],
    });
    const draft = privateDraftFixture("PAGE", 0);
    draft.aggregate.snapshot.fields.layout = "HOME";
    // A fresh SWR cache, so the page list from earlier tests does not stand in for this one.
    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <HomepageEditor
          contentId="home-1"
          initial={initial}
          onSubmitAction={vi.fn(async () => true)}
          privateEditing={{
            draft,
            reloadAction: vi.fn(async () => undefined),
            offerRecovery: false,
          }}
        />
      </SWRConfig>,
    );

    // The choice is enabled once the published pages have loaded.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Selected page" }),
      ).toBeEnabled(),
    );
    expect(visibilityButton("Featured carousel")).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Drag Featured carousel to reorder" }),
    ).toBeEnabled();
  });

  it("keeps document details and base content in the primary column and publishing in the secondary column", () => {
    renderEditor();

    const details = screen.getByRole("heading", { name: "Document details" });
    const base = screen.getByRole("heading", { name: "Base content" });
    const publishing = screen.getByRole("heading", { name: "Publishing" });
    const primary = details.closest(".admin-writing-primary");
    const aside = publishing.closest(".admin-editor-aside");

    expect(primary).not.toBeNull();
    expect(primary).toContainElement(base);
    expect(aside).not.toBeNull();
    expect(aside).not.toContainElement(details);
    expect(primary).not.toContainElement(publishing);
  });

  it("offers only the title and publication, never a URL, page type, body, cover or tags", () => {
    renderEditor();

    expect(screen.getByLabelText("Title")).toHaveValue("Homepage");
    // The Homepage has no author, so the publication panel shows none.
    expect(screen.queryByText(/Author/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("URL")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Page type")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Body" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Cover" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Assign on save" }),
    ).not.toBeInTheDocument();
  });

  it("publishes only: the Homepage cannot be offered as a draft", () => {
    renderEditor();

    const status = screen.getByLabelText("Status");
    expect(within(status).getAllByRole("option")).toHaveLength(1);
    expect(
      within(status).getByRole("option", { name: "Published" }),
    ).toBeInTheDocument();
  });

  it("saves the composition with the page record when a section is switched on", async () => {
    const save = vi.fn(async () => true);
    renderEditor(initial, save);

    fireEvent.click(visibilityButton("Featured stories"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        homepageComposition: expect.objectContaining({
          featured: expect.objectContaining({ enabled: true }),
        }),
      }),
    );
  });

  it("shows the stored Search description in the Details card", () => {
    renderEditor({
      ...initial,
      excerpt: [{ type: "paragraph", children: [{ text: "Stored summary" }] }],
    });

    expect(screen.getByLabelText("Search description")).toHaveValue(
      "Stored summary",
    );
  });

  it("saves an edited Search description with the Homepage record", async () => {
    const save = vi.fn(async () => true);
    renderEditor(initial, save);

    fireEvent.change(screen.getByLabelText("Search description"), {
      target: { value: "Search text for the Homepage" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        excerpt: [
          {
            type: "paragraph",
            children: [{ text: "Search text for the Homepage" }],
          },
        ],
      }),
    );
  });

  it("reports what a publish removed and adopts the composition the server stored", async () => {
    const stored = {
      ...DEFAULT_HOMEPAGE_SETTINGS,
      featured: { ...DEFAULT_HOMEPAGE_SETTINGS.featured, enabled: true },
    };
    const save = vi.fn(async () => ({
      status: "PUBLISHED" as const,
      publishedAt: null,
      homepageComposition: stored,
      homepagePublication: { removedReferences: 1, baseFellBack: false },
    }));
    renderEditor(initial, save);

    // Save stays disabled until the composition changes, so the test makes a real change first.
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.click(visibilityButton("Featured stories"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText(
        "Published. Homepage references that are no longer public were removed.",
      ),
    ).toBeVisible();
    expect(visibilityButton("Featured stories")).toHaveAccessibleName(/^Hide /);
  });
});
