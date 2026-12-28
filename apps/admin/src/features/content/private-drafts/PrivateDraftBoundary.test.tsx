import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminLocaleProvider } from "@/lib/i18n/admin-locale";

import { privatePageValues, privatePostValues } from "./private-draft.client";
import { privateDraftFixture } from "./private-draft.fixtures";
import { PrivateDraftBoundary } from "./PrivateDraftBoundary";

type DraftKind = ReturnType<typeof privateDraftFixture>["aggregate"]["kind"];
type DraftResponses = {
  get: () => Response;
  put?: () => Response;
};

const draftEndpoint = "/api/private-drafts/page";
const unexpectedRequests: string[] = [];
const { fetchMock, jsonFetcher, push, replace, homepageEditorProps } =
  vi.hoisted(() => ({
    fetchMock: vi.fn<typeof import("@/lib/api").apiFetch>(),
    jsonFetcher: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    homepageEditorProps: vi.fn(),
  }));
vi.mock("@/lib/api", () => ({ apiFetch: fetchMock, jsonFetcher }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }));
vi.mock("@/features/homepage/HomepageEditor/HomepageEditor", () => ({
  HomepageEditor: (props: unknown) => {
    homepageEditorProps(props);

    return null;
  },
}));
vi.mock("@/ui/components/SlateEditor", () => ({
  SlateEditor: () => null,
  EMPTY_SLATE_VALUE: [{ type: "paragraph", children: [{ text: "" }] }],
}));
vi.mock("@/features/taxonomy/TagsField", () => ({ TagsField: () => null }));

beforeEach(() => {
  fetchMock.mockReset();
  jsonFetcher.mockResolvedValue({ id: null });
  push.mockReset();
  replace.mockReset();
  homepageEditorProps.mockReset();
  unexpectedRequests.length = 0;
});

afterEach(() => {
  try {
    cleanup();
  } finally {
    vi.useRealTimers();
  }

  // Admission and save catch transport errors, so also surface them in teardown.
  expect(unexpectedRequests, "Unexpected private draft API requests").toEqual(
    [],
  );
});

function requestMethod(init?: RequestInit) {
  return (init?.method ?? "GET").toUpperCase();
}

function mockDraftRequests({ get, put }: DraftResponses) {
  fetchMock.mockImplementation(async (path, init) => {
    const method = requestMethod(init);

    if (path === draftEndpoint && method === "GET") {
      return get();
    }

    if (path === draftEndpoint && method === "PUT" && put) {
      return put();
    }

    const request = `${method} ${path}`;
    unexpectedRequests.push(request);
    throw new Error(`Unexpected private draft API request: ${request}`);
  });
}

function renderDraftBoundary(kind: DraftKind, wrapper?: typeof StrictMode) {
  render(
    <PrivateDraftBoundary id="page" kind={kind}>
      <button>Legacy Save</button>
    </PrivateDraftBoundary>,
    { wrapper },
  );
}

function openPrivateEditor(kind: DraftKind) {
  mockDraftRequests({
    get: () => Response.json(privateDraftFixture(kind, 2)),
  });
  renderDraftBoundary(kind);

  return screen.findByRole("region", { name: "Private draft" });
}

function draftRequests(method: "GET" | "PUT") {
  return fetchMock.mock.calls.filter(
    ([, init]) => requestMethod(init) === method,
  );
}

function readSingleDraftPutBody(): unknown {
  const requests = draftRequests("PUT");
  expect(requests).toHaveLength(1);
  const [path, init] = requests[0] ?? [];
  expect(path).toBe(draftEndpoint);

  if (typeof init?.body !== "string") {
    throw new Error("Expected a JSON body for the private draft request");
  }

  return JSON.parse(init.body);
}

/** A saved private revision that differs from the live page, with a known save time and title. */
function recoverableDraft(kind: DraftKind) {
  const draft = privateDraftFixture(kind, 2);
  draft.pendingPrivateChanges = true;
  draft.aggregate.savedAt = "2026-11-20T10:00:00Z";
  draft.aggregate.snapshot.fields.title = "Recovered title";

  return draft;
}

function openDraftRecoveryDialog(action: string, title: string) {
  fireEvent.click(
    screen.getByText("Draft recovery and history", { exact: true }),
  );
  fireEvent.click(screen.getByRole("button", { name: action }));

  return screen.getByRole("dialog", { name: title });
}

function beforeUnloadIsPrevented() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);

  return event.defaultPrevented;
}

describe("private editor values", () => {
  it("uses current tag labels while retaining canonical relationship identities", () => {
    const draft = privateDraftFixture();
    draft.aggregate.snapshot.relationships.tagIds = ["tag"];
    draft.taxonomyLabels = [
      { id: "tag", name: "Readable tag", slug: "readable-tag" },
    ];

    expect(privatePageValues(draft).tags).toEqual(draft.taxonomyLabels);
    expect(privatePostValues(draft).tags).toEqual(draft.taxonomyLabels);
  });

  it("keeps the author name that the draft envelope carries", () => {
    const draft = privateDraftFixture("POST");
    draft.authorName = "Ada Editor";

    expect(privatePostValues(draft).authorName).toBe("Ada Editor");
    expect(privatePageValues(draft).authorName).toBe("Ada Editor");
  });

  it("shows post categories by name, as well as tags", () => {
    const draft = privateDraftFixture("POST");
    draft.aggregate.snapshot.relationships.categoryIds = ["category"];
    draft.taxonomyLabels = [
      { id: "category", name: "Analysis", slug: "analysis" },
    ];

    expect(privatePostValues(draft).categories).toEqual([
      { id: "category", name: "Analysis", slug: "analysis" },
    ]);
  });

  it("shows the file name of the cover and gallery media, not only their identifiers", () => {
    const draft = privateDraftFixture("PAGE");
    draft.aggregate.snapshot.relationships.coverId = "cover";
    draft.aggregate.snapshot.relationships.gallery = [
      { mediaId: "photo", sort: 0 },
    ];
    draft.mediaLabels = [
      {
        id: "cover",
        url: "/media/cover",
        filename: "cover.webp",
        alt: "Cover alt",
      },
      {
        id: "photo",
        url: "/media/photo",
        filename: "lighthouse.jpg",
        alt: "Lighthouse",
      },
    ];

    const values = privatePageValues(draft);

    expect(values.gallery).toEqual([
      {
        id: "photo",
        url: "/media/photo",
        filename: "lighthouse.jpg",
        alt: "Lighthouse",
      },
    ]);
    expect(values.cover).toMatchObject({ id: "cover", filename: "cover.webp" });
  });
});

describe("private editor admission", () => {
  it("checks admission once per editor mount, including the Strict Mode second effect", async () => {
    mockDraftRequests({
      get: () =>
        Response.json({ code: "PRIVATE_DRAFT_DISABLED" }, { status: 503 }),
    });

    renderDraftBoundary("PAGE", StrictMode);

    expect(
      await screen.findByRole("button", { name: "Legacy Save" }),
    ).toBeVisible();
    expect(draftRequests("GET")).toHaveLength(1);
  });

  it("shows legacy Save only after the server explicitly disables private drafts", async () => {
    mockDraftRequests({
      get: () =>
        Response.json({ code: "PRIVATE_DRAFT_DISABLED" }, { status: 503 }),
    });

    renderDraftBoundary("PAGE");

    expect(screen.queryByText("Legacy Save")).not.toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Legacy Save" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Private draft" }),
    ).not.toBeInTheDocument();
  });

  it("keeps legacy Save hidden when admission returns 403", async () => {
    mockDraftRequests({ get: () => Response.json({}, { status: 403 }) });
    renderDraftBoundary("PAGE");

    expect(
      await screen.findByText(/Private editing could not be loaded/),
    ).toBeVisible();
    expect(screen.queryByText("Legacy Save")).not.toBeInTheDocument();
  });
});

describe.each<DraftKind>(["PAGE", "POST"])("%s private editor", (kind) => {
  it("offers the saved draft in a dialog over the inert editor, without saving", async () => {
    mockDraftRequests({ get: () => Response.json(recoverableDraft(kind)) });

    renderDraftBoundary(kind);
    const dialog = await screen.findByRole("dialog", {
      name: "Unsaved changes found",
    });

    expect(dialog).toHaveAccessibleDescription(
      /You have a saved draft from .* at /,
    );
    expect(
      within(dialog).getByRole("button", { name: "Restore my draft" }),
    ).toHaveFocus();
    expect(document.getElementById("admin-content-editor")).toHaveAttribute(
      "inert",
    );
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(
      "Recovered title",
    );

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    act(() => vi.advanceTimersByTime(5_000));
    expect(draftRequests("PUT")).toHaveLength(0);
  });

  it("restores the saved draft into the editor without publishing or saving it", async () => {
    mockDraftRequests({ get: () => Response.json(recoverableDraft(kind)) });
    renderDraftBoundary(kind);

    fireEvent.click(
      await screen.findByRole("button", { name: "Restore my draft" }),
    );

    expect(
      screen.queryByRole("dialog", { name: "Unsaved changes found" }),
    ).not.toBeInTheDocument();
    expect(document.getElementById("admin-content-editor")).not.toHaveAttribute(
      "inert",
    );
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(
      "Recovered title",
    );
    expect(draftRequests("PUT")).toHaveLength(0);
  });

  it("treats Escape and backdrop clicks as no decision, neither restoring nor discarding", async () => {
    mockDraftRequests({ get: () => Response.json(recoverableDraft(kind)) });
    renderDraftBoundary(kind);
    const dialog = await screen.findByRole("dialog", {
      name: "Unsaved changes found",
    });

    expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(
      false,
    );
    fireEvent.click(dialog);

    expect(
      screen.getByRole("dialog", { name: "Unsaved changes found" }),
    ).toBeVisible();
    expect(draftRequests("PUT")).toHaveLength(0);
  });

  it("asks for confirmation before using the current version, and cancelling keeps the draft", async () => {
    mockDraftRequests({ get: () => Response.json(recoverableDraft(kind)) });
    renderDraftBoundary(kind);
    fireEvent.click(
      await screen.findByRole("button", { name: "Use current version" }),
    );

    const confirmation = screen.getByRole("dialog", {
      name: "Discard saved draft?",
    });
    expect(confirmation).toHaveAccessibleDescription(
      /replaced by the current version/,
    );
    expect(
      within(confirmation).getByRole("button", { name: "Cancel" }),
    ).toHaveFocus();

    fireEvent.click(
      within(confirmation).getByRole("button", { name: "Cancel" }),
    );

    expect(
      screen.queryByRole("dialog", { name: "Discard saved draft?" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Unsaved changes found" }),
    ).toBeVisible();
    expect(draftRequests("PUT")).toHaveLength(0);
  });

  it("discards the saved draft after confirmation and reloads the current version", async () => {
    const liveDraft = privateDraftFixture(kind, 3);
    liveDraft.aggregate.snapshot.fields.title = "Live title";
    const getDraft = vi.fn(() => Response.json(liveDraft));
    getDraft.mockImplementationOnce(() =>
      Response.json(recoverableDraft(kind)),
    );
    mockDraftRequests({
      get: getDraft,
      put: () => Response.json(privateDraftFixture(kind, 3)),
    });
    renderDraftBoundary(kind);

    fireEvent.click(
      await screen.findByRole("button", { name: "Use current version" }),
    );
    fireEvent.click(
      within(
        screen.getByRole("dialog", { name: "Discard saved draft?" }),
      ).getByRole("button", { name: "Discard draft" }),
    );

    expect(await screen.findByDisplayValue("Live title")).toBeVisible();
    expect(
      screen.queryByRole("dialog", { name: "Unsaved changes found" }),
    ).not.toBeInTheDocument();
    expect(readSingleDraftPutBody()).toMatchObject({ operation: "RESET" });
    expect(fetchMock.mock.calls.map(([, init]) => requestMethod(init))).toEqual(
      ["GET", "PUT", "GET"],
    );
  });

  it("keeps the recovery choices available when the discard is refused", async () => {
    mockDraftRequests({
      get: () => Response.json(recoverableDraft(kind)),
      put: () => Response.json({}, { status: 403 }),
    });
    renderDraftBoundary(kind);
    fireEvent.click(
      await screen.findByRole("button", { name: "Use current version" }),
    );
    const confirmation = screen.getByRole("dialog", {
      name: "Discard saved draft?",
    });

    await act(async () =>
      fireEvent.click(
        within(confirmation).getByRole("button", { name: "Discard draft" }),
      ),
    );

    expect(
      await within(confirmation).findByText(/Discard could not be confirmed/),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Restore my draft" }),
    ).toBeEnabled();
  });

  it("keeps technical details collapsed until the editor opens them", async () => {
    mockDraftRequests({ get: () => Response.json(recoverableDraft(kind)) });
    renderDraftBoundary(kind);
    const dialog = await screen.findByRole("dialog", {
      name: "Unsaved changes found",
    });

    const details = within(dialog).getByText("Details").closest("details");

    expect(details).not.toHaveAttribute("open");

    fireEvent.click(within(dialog).getByText("Details"));

    expect(details).toHaveAttribute("open");
    expect(
      within(dialog).getByText("Draft revision").nextElementSibling,
    ).toHaveTextContent("2");
  });

  it("explains an older-version draft and warns inside the editor once it is restored", async () => {
    const draft = recoverableDraft(kind);
    draft.currentSourceVersion = 3;
    mockDraftRequests({ get: () => Response.json(draft) });
    renderDraftBoundary(kind);

    const dialog = await screen.findByRole("dialog", {
      name: "Your draft is based on an older version",
    });

    const contentType = kind === "PAGE" ? "page" : "post";

    expect(dialog).toHaveAccessibleDescription(
      new RegExp(`The ${contentType} has been updated since then`),
    );
    expect(dialog).toHaveTextContent(
      "Which version would you like to continue editing?",
    );
    expect(
      screen.queryByText(/saving is blocked until the conflict is resolved/),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Restore my draft" }),
    );

    // The warning names the blocked save, the next action and its consequence.
    const warning = await screen.findByRole("alert");
    expect(warning).toHaveTextContent(
      `This draft is based on an older version of the ${contentType}, so saving is blocked until the conflict is resolved.`,
    );
    expect(warning).toHaveTextContent("Reset private draft to live source");
    expect(warning).toHaveTextContent("Draft recovery and history");
    expect(warning).toHaveTextContent(
      "earlier revisions stay in the draft history",
    );
    expect(
      screen.getByRole("button", { name: "Save private draft" }),
    ).toBeDisabled();
    expect(draftRequests("PUT")).toHaveLength(0);
  });

  it("keeps Save private draft disabled after an edit while the older version blocks saving", async () => {
    const draft = recoverableDraft(kind);
    draft.currentSourceVersion = 3;
    mockDraftRequests({ get: () => Response.json(draft) });
    renderDraftBoundary(kind);
    const dialog = await screen.findByRole("dialog", {
      name: "Your draft is based on an older version",
    });

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Restore my draft" }),
    );
    await screen.findByRole("alert");
    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
      target: { value: "Edited while blocked" },
    });

    expect(
      screen.getByRole("button", { name: "Save private draft" }),
    ).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "saving is blocked until the conflict is resolved",
    );
    expect(draftRequests("PUT")).toHaveLength(0);
  });

  it("shows the Hungarian recovery wording and actions", async () => {
    mockDraftRequests({ get: () => Response.json(recoverableDraft(kind)) });
    render(
      <AdminLocaleProvider locale="hu">
        <PrivateDraftBoundary id="page" kind={kind}>
          <button>Legacy Save</button>
        </PrivateDraftBoundary>
      </AdminLocaleProvider>,
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Nem véglegesített módosítások",
    });

    expect(dialog).toHaveAccessibleDescription(
      /Van egy korábban mentett piszkozatod/,
    );
    expect(
      within(dialog).getByRole("button", { name: "Piszkozat visszaállítása" }),
    ).toBeVisible();
    expect(
      within(dialog).getByRole("button", {
        name: "Aktuális verzió használata",
      }),
    ).toBeVisible();
  });

  it("renders the admitted draft with accessible publication guidance", async () => {
    const draftRegion = await openPrivateEditor(kind);

    expect(draftRegion).toBeVisible();
    // A saved, unchanged draft shows its sync state; the guidance appears only when publication is locked.
    expect(draftRegion).toHaveTextContent(
      "Private content matches the public source",
    );
    expect(draftRegion).not.toHaveTextContent(
      "require an explicit publication command",
    );
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(
      "Original",
    );
    expect(
      screen.getByRole("button", { name: "Save private draft" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Legacy Save" }),
    ).not.toBeInTheDocument();
  });

  it("requires separate confirmation to publish a saved draft", async () => {
    const publication = within(await openPrivateEditor(kind));
    const publish = publication.getByRole("button", {
      name: "Publish Changes",
    });

    expect(publish).toBeEnabled();
    expect(
      publication.getByRole("button", { name: "Unpublish" }),
    ).toBeEnabled();

    fireEvent.click(publish);

    expect(
      screen.getByRole("dialog", {
        name: "Publish accepted private revision?",
      }),
    ).toBeVisible();
    expect(draftRequests("PUT")).toHaveLength(0);
  });

  it("disables the legacy Status and Publish date fields", async () => {
    await openPrivateEditor(kind);

    expect(screen.getByLabelText("Status", { exact: true })).toBeDisabled();
    expect(
      screen
        .getAllByLabelText("Publish date", { exact: true })
        .find((field) => field.id !== "private-schedule-date"),
    ).toBeDisabled();
  });

  it("sends one private title update and displays the acknowledged revision", async () => {
    const editedTitle = "Private changed";
    const savedDraft = privateDraftFixture(kind, 3);
    savedDraft.aggregate.snapshot.fields.title = editedTitle;
    mockDraftRequests({
      get: () => Response.json(privateDraftFixture(kind, 2)),
      put: () => Response.json(savedDraft),
    });
    renderDraftBoundary(kind, StrictMode);
    const title = await screen.findByRole("textbox", { name: "Title" });

    const save = screen.getByRole("button", { name: "Save private draft" });
    fireEvent.change(title, { target: { value: editedTitle } });
    expect(draftRequests("PUT")).toHaveLength(0);
    fireEvent.click(save);

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /^Private draft saved · revision 3$/,
      );
    });
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(
      editedTitle,
    );
    expect(
      screen.queryByRole("button", { name: "Legacy Save" }),
    ).not.toBeInTheDocument();

    const body = readSingleDraftPutBody();
    expect(body).toMatchObject({
      expectedDraftVersion: 2,
      edit: { patch: { title: editedTitle } },
    });
    expect(body).not.toHaveProperty("edit.patch.content");
    expect(body).not.toHaveProperty("operation");
  });
});

describe("private draft recovery", () => {
  it("warns about unsaved edits until confirmed discard cancels autosave", async () => {
    await openPrivateEditor("PAGE");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const title = screen.getByRole("textbox", { name: "Title" });

    fireEvent.change(title, { target: { value: "Unsent" } });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Unsaved private changes",
    );
    expect(beforeUnloadIsPrevented()).toBe(true);

    const dialog = openDraftRecoveryDialog(
      "Discard local changes",
      "Discard local changes?",
    );
    expect(title).toHaveValue("Unsent");

    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue(
      "Original",
    );
    expect(beforeUnloadIsPrevented()).toBe(false);

    act(() => vi.advanceTimersByTime(1_000));
    expect(draftRequests("PUT")).toHaveLength(0);
  });

  it("warns that history is retained and reloads the server snapshot after reset", async () => {
    const reloadedDraft = privateDraftFixture("POST", 3);
    reloadedDraft.aggregate.snapshot.fields.title = "Live title";
    const getDraft = vi.fn(() => Response.json(reloadedDraft));
    getDraft.mockImplementationOnce(() =>
      Response.json(privateDraftFixture("POST", 2)),
    );
    mockDraftRequests({
      get: getDraft,
      put: () => Response.json(privateDraftFixture("POST", 3)),
    });

    renderDraftBoundary("POST");
    await screen.findByRole("region", { name: "Private draft" });

    const resetDialog = openDraftRecoveryDialog(
      "Reset private draft to live source",
      "Reset persisted private draft?",
    );
    expect(resetDialog).toHaveTextContent("immutable historical storage");

    fireEvent.click(
      within(resetDialog).getByRole("button", { name: "Confirm" }),
    );

    expect(await screen.findByDisplayValue("Live title")).toBe(
      screen.getByRole("textbox", { name: "Title" }),
    );
    expect(fetchMock.mock.calls.map(([, init]) => requestMethod(init))).toEqual(
      ["GET", "PUT", "GET"],
    );
    expect(readSingleDraftPutBody()).toMatchObject({
      operation: "RESET",
      edit: { patch: {} },
    });
  });
});

describe("private Homepage draft", () => {
  function homepageDraft() {
    const draft = privateDraftFixture("PAGE", 2);
    draft.aggregate.snapshot.fields.layout = "HOME";

    return draft;
  }

  it("opens the Homepage editor with the private draft on the Homepage route", async () => {
    mockDraftRequests({ get: () => Response.json(homepageDraft()) });
    render(
      <PrivateDraftBoundary id="page" kind="PAGE" homepageEditor>
        <button>Legacy Save</button>
      </PrivateDraftBoundary>,
    );

    await waitFor(() =>
      expect(homepageEditorProps).toHaveBeenCalledWith(
        expect.objectContaining({
          contentId: "page",
          privateEditing: expect.objectContaining({ draft: expect.anything() }),
        }),
      ),
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it("forwards a private Homepage draft opened through the Pages route to the Homepage editor", async () => {
    mockDraftRequests({ get: () => Response.json(homepageDraft()) });
    render(
      <PrivateDraftBoundary id="page" kind="PAGE">
        <button>Legacy Save</button>
      </PrivateDraftBoundary>,
    );

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/admin/homepage"),
    );
    expect(homepageEditorProps).not.toHaveBeenCalled();
  });
});
