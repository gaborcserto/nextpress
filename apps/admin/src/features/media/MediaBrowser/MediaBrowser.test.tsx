import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { initialMediaQuery, MediaBrowser } from "./MediaBrowser";

const { useSWR, mutateCache, jsonFetcher } = vi.hoisted(() => ({
  useSWR: vi.fn(),
  mutateCache: vi.fn(),
  jsonFetcher: vi.fn(),
}));
vi.mock("swr", () => ({
  default: useSWR,
  useSWRConfig: () => ({ mutate: mutateCache }),
}));
vi.mock("@/lib/api", () => ({ jsonFetcher }));

afterEach(() => {
  vi.restoreAllMocks();
});

const emptyCollection = { items: [], hasMore: false, page: 1 };

function renderBrowser(query = initialMediaQuery, onQuery = vi.fn()) {
  return render(
    <MediaBrowser query={query} onQuery={onQuery} onAsset={vi.fn()} />,
  );
}

function mockSWR(
  collection: {
    items: { id: string; [key: string]: unknown }[];
    hasMore: boolean;
  } = emptyCollection,
  folders: {
    id: string;
    name: string;
    parentId: string | null;
    childCount: number;
    mediaCount: number;
  }[] = [],
) {
  useSWR.mockImplementation((key: string) =>
    key === null
      ? { data: undefined }
      : key?.startsWith("/api/media/folders?")
        ? { data: { items: folders, nextCursor: null } }
        : key?.startsWith("/api/media/folders/")
          ? { data: [] }
          : { data: collection },
  );
}

describe("MediaBrowser empty states", () => {
  it("opens the picker from an empty collection", () => {
    const onUploadTile = vi.fn();
    mockSWR();
    render(
      <MediaBrowser
        query={initialMediaQuery}
        onQuery={vi.fn()}
        onAsset={vi.fn()}
        onUploadTile={onUploadTile}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Upload files" }));
    expect(onUploadTile).toHaveBeenCalledOnce();
  });
  it("shows the upload hint in the library footer and hides it during selection", () => {
    mockSWR();
    render(
      <MediaBrowser
        library
        query={initialMediaQuery}
        onQuery={vi.fn()}
        onAsset={vi.fn()}
      />,
    );

    expect(screen.getByText(/Drag and drop files anywhere/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Select media" }));
    expect(screen.queryByText(/Drag and drop files anywhere/)).toBeNull();
  });
  it("shows the upload guidance when the library has no files", () => {
    mockSWR();

    renderBrowser();

    expect(
      screen.getByRole("heading", { name: "No files uploaded yet" }),
    ).toBeVisible();
    expect(
      screen.getByText(
        "Upload images or documents to start building your media library.",
      ),
    ).toBeVisible();
  });

  it("shows a filter message when a search has no matches", () => {
    mockSWR();

    renderBrowser({ ...initialMediaQuery, q: "missing" });

    expect(
      screen.getByRole("heading", { name: "No files match these filters" }),
    ).toBeVisible();
    expect(screen.queryByText(/building your media library/)).toBeNull();
  });

  it("submits the search from Enter or the embedded search button", () => {
    const onQuery = vi.fn();
    mockSWR();
    renderBrowser(initialMediaQuery, onQuery);

    const input = screen.getByRole("textbox", { name: "Search media" });
    fireEvent.change(input, { target: { value: "cover" } });
    fireEvent.submit(input.closest("form")!);

    expect(onQuery).toHaveBeenLastCalledWith({
      ...initialMediaQuery,
      q: "cover",
    });

    const search = screen.getByRole("button", { name: "Search" });
    expect(search.children).toHaveLength(1);
    expect(search.querySelector(":scope > svg")).toBeInTheDocument();
    fireEvent.click(search);
    expect(onQuery).toHaveBeenCalledTimes(2);
  });

  it("toggles sort direction and resets pagination", () => {
    const onQuery = vi.fn();
    mockSWR();
    renderBrowser({ ...initialMediaQuery, page: 2 }, onQuery);

    const sort = within(screen.getByRole("group", { name: "Sort by" }));
    expect(sort.getByRole("combobox", { name: "Sort by" })).toHaveValue(
      "createdAt",
    );

    const direction = sort.getByRole("button", { name: "Ascending" });
    expect(direction).toHaveAttribute("title", "Ascending");
    expect(direction.children).toHaveLength(1);
    expect(direction.querySelector(":scope > svg")).toBeInTheDocument();
    expect(direction).not.toHaveAttribute("aria-busy");
    fireEvent.click(direction);

    expect(onQuery).toHaveBeenCalledWith({
      ...initialMediaQuery,
      page: 1,
      direction: "asc",
    });
  });

  it("switches views with accessible icon toggles", () => {
    const onView = vi.fn();
    mockSWR();
    render(
      <MediaBrowser
        query={initialMediaQuery}
        onQuery={vi.fn()}
        onAsset={vi.fn()}
        onView={onView}
      />,
    );

    const view = within(screen.getByRole("group", { name: "View" }));
    const grid = view.getByRole("button", { name: "Grid" });
    const list = view.getByRole("button", { name: "List" });
    expect(grid).toHaveAttribute("aria-pressed", "true");
    expect(list).toHaveAttribute("aria-pressed", "false");
    expect(grid).toHaveAttribute("title", "Grid");
    expect(grid.children).toHaveLength(1);
    expect(list.children).toHaveLength(1);
    expect(grid.querySelector(":scope > svg")).toBeInTheDocument();
    expect(list.querySelector(":scope > svg")).toBeInTheDocument();

    fireEvent.click(list);
    expect(onView).toHaveBeenCalledWith("list");
    expect(onView).toHaveBeenCalledOnce();
  });

  it("does not show an empty state while loading or after a request error", () => {
    let mediaRequest = 0;
    useSWR.mockImplementation((key: string) => {
      if (key?.startsWith("/api/media/folders?")) {
        return { data: { items: [], nextCursor: null } };
      }

      if (key?.startsWith("/api/media/folders/")) {
        return { data: [] };
      }

      return mediaRequest++ === 0
        ? { isLoading: true }
        : { error: new Error(), isLoading: false };
    });

    const { rerender } = renderBrowser();

    expect(screen.getByRole("status")).toHaveTextContent("Loading media");
    expect(
      screen.queryByRole("heading", { name: "No files uploaded yet" }),
    ).toBeNull();

    rerender(
      <MediaBrowser
        query={initialMediaQuery}
        onQuery={vi.fn()}
        onAsset={vi.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Unable to load media");
    expect(
      screen.queryByRole("heading", { name: "No files uploaded yet" }),
    ).toBeNull();
  });
});

it("reveals a complete document filename from the existing asset button", () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(80);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(240);
  const filename = "typography-and-structured-content-public-style-guide.pdf";
  const asset = {
    id: "style-guide",
    filename,
    caption: "Style guide",
    mime: "application/pdf",
    size: 1024,
    createdAt: "2026-09-25T10:00:00.000Z",
  };
  const onAsset = vi.fn();
  mockSWR({ ...emptyCollection, items: [asset] });
  render(
    <MediaBrowser
      query={initialMediaQuery}
      onQuery={vi.fn()}
      onAsset={onAsset}
    />,
  );

  const button = screen.getByRole("button", { name: /Style guide/ });
  fireEvent.focus(button);

  expect(screen.getByRole("tooltip")).toHaveTextContent(filename);
  expect(button).not.toHaveAttribute("title");

  fireEvent.click(button);

  expect(onAsset).toHaveBeenCalledWith(asset);
});

it("shows file type, size, dimensions and creation date in list view", () => {
  const asset = {
    id: "media-a",
    filename: "garden.webp",
    mime: "image/webp",
    originalMime: "image/webp",
    width: 1200,
    height: 800,
    size: 2048,
    createdAt: "2026-09-25T10:00:00.000Z",
  };
  mockSWR({ ...emptyCollection, items: [asset] });

  render(
    <MediaBrowser
      query={initialMediaQuery}
      view="list"
      onQuery={vi.fn()}
      onAsset={vi.fn()}
    />,
  );

  const file = screen.getByRole("button", { name: /garden\.webp/ });
  expect(file).toHaveTextContent("image/webp");
  expect(file).toHaveTextContent("2 KiB");
  expect(file).toHaveTextContent("1200 × 800 px");
  expect(file).toHaveTextContent("Created");
});

it("navigates into the current folder and keeps the selected asset query local", () => {
  const onQuery = vi.fn();
  mockSWR(emptyCollection, [
    {
      id: "folder-a",
      name: "Events",
      parentId: null,
      childCount: 0,
      mediaCount: 1,
    },
  ]);
  render(
    <MediaBrowser
      library
      query={initialMediaQuery}
      onQuery={onQuery}
      onAsset={vi.fn()}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: /Events/ }));

  expect(onQuery).toHaveBeenCalledWith({
    ...initialMediaQuery,
    folderId: "folder-a",
    page: 1,
  });
});

it("keeps folder management compact and opens folder creation in a dialog", () => {
  mockSWR(emptyCollection, [
    {
      id: "folder-a",
      name: "Events",
      parentId: null,
      childCount: 0,
      mediaCount: 0,
    },
  ]);
  render(
    <MediaBrowser
      library
      canManageFolders
      query={initialMediaQuery}
      onQuery={vi.fn()}
      onAsset={vi.fn()}
    />,
  );

  expect(screen.queryByLabelText("Folder name")).not.toBeInTheDocument();
  expect(
    within(screen.getByRole("list", { name: "Folders" })).getByRole("button", {
      name: /^Events/,
    }),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Folder actions: Events" }),
  ).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: "New folder" }));

  expect(screen.getByRole("dialog", { name: "New folder" })).toBeVisible();
  expect(screen.getByLabelText("Folder name")).toBeVisible();
  expect(
    screen.getByRole("navigation", { name: "Choose a destination folder" }),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Selected destination" }),
  ).toBeVisible();
});

it("offers folder rename, move and safe deletion from its dropdown", () => {
  mockSWR(emptyCollection, [
    {
      id: "folder-a",
      name: "Events",
      parentId: null,
      childCount: 0,
      mediaCount: 0,
    },
  ]);
  render(
    <MediaBrowser
      library
      canManageFolders
      query={initialMediaQuery}
      onQuery={vi.fn()}
      onAsset={vi.fn()}
    />,
  );

  fireEvent.click(
    screen.getByRole("button", { name: "Folder actions: Events" }),
  );
  expect(screen.getByRole("menuitem", { name: "Rename folder" })).toBeVisible();
  expect(screen.getByRole("menuitem", { name: "Move folder" })).toBeVisible();
  expect(screen.getByRole("menuitem", { name: "Delete folder" })).toBeVisible();

  fireEvent.click(screen.getByRole("menuitem", { name: "Rename folder" }));
  expect(screen.getByRole("dialog", { name: "Rename folder" })).toBeVisible();
  expect(screen.getByLabelText("Folder name")).toHaveValue("Events");
  expect(screen.queryByLabelText("Parent folder")).not.toBeInTheDocument();
});

it("shows bulk move controls only after media is selected", () => {
  const asset = {
    id: "media-a",
    filename: "cover.webp",
    url: "/media/media-a",
    mime: "image/webp",
    width: 1200,
    height: 900,
    variants: [],
    size: 1024,
    createdAt: "2026-09-25T10:00:00.000Z",
  };
  mockSWR({ ...emptyCollection, items: [asset] });
  render(
    <MediaBrowser
      library
      query={initialMediaQuery}
      onQuery={vi.fn()}
      onAsset={vi.fn()}
    />,
  );

  expect(screen.queryByRole("button", { name: "Move selected" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Select media" }));
  fireEvent.click(screen.getByRole("button", { name: /cover.webp/ }));

  expect(
    screen.getByRole("button", { name: "Cancel selection" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Move selected" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Move selected" }));
  expect(screen.getByRole("dialog", { name: "Move selected" })).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Selected destination" }),
  ).toBeVisible();
});
