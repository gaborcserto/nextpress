import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { SWRConfig } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ContentList from "./ContentList";

import type { ReactNode } from "react";

const auth = vi.hoisted(() => ({ role: "ADMIN" }));
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api", () => ({
  jsonFetcher: async (url: string) =>
    url.includes("/api/admin/tags")
      ? {
          items: [
            {
              id: "taxonomy-id",
              name: url.includes("CATEGORY") ? "News category" : "News tag",
              slug: url.includes("CATEGORY") ? "news-category" : "news-tag",
              usedCount: 1,
            },
          ],
          page: 1,
          limit: 100,
          total: 1,
          pages: 1,
        }
      : {
          user: {
            id: "user",
            name: "User",
            email: null,
            image: null,
            role: auth.role,
          },
        },
}));

const props = {
  heading: "Pages",
  createHref: "/admin/pages/new",
  createLabel: "Create Page",
  editHrefAction: (id: string) => `/admin/pages/${id}`,
  items: [
    {
      id: "page-1",
      title: "Home",
      slug: "home",
      status: "DRAFT" as const,
      publishedAt: null,
      publicationState: "DRAFT" as const,
      workingVersion: 0,
    },
  ],
};

function renderList(children: ReactNode) {
  const cache = new Map();

  return render(
    <SWRConfig value={{ provider: () => cache }}>{children}</SWRConfig>,
  );
}

/** Each row keeps its actions behind one ⋯ menu named after the row. */
async function openRowMenu(title: string) {
  return screen.findByRole("group", { name: `Actions for ${title}` });
}

describe("ContentList", () => {
  beforeEach(() => {
    auth.role = "ADMIN";
    router.push.mockClear();
  });

  it.each(["ADMIN", "EDITOR"])("offers Delete to %s", async (role) => {
    auth.role = role;
    renderList(<ContentList {...props} onDeleteAction={vi.fn()} />);
    const menu = await openRowMenu("Home");

    expect(within(menu).getByRole("button", { name: "Edit" })).toBeVisible();
    expect(within(menu).getByRole("button", { name: "Delete" })).toBeEnabled();
  });

  it("keeps protected system page deletion disabled and explains why", async () => {
    renderList(
      <ContentList
        {...props}
        items={[
          {
            ...props.items[0],
            canDelete: false,
            publicPath: "/",
            systemPage: true,
          },
        ]}
        onDeleteAction={vi.fn()}
      />,
    );

    await screen.findByRole("table", { name: "Pages" });
    const title = screen.getByRole("link", { name: "Home" });
    const systemPage = screen.getByText("System page");
    const menu = await openRowMenu("Home");
    const remove = within(menu).getByRole("button", { name: "Delete" });

    expect(title.parentElement?.parentElement).toContainElement(systemPage);
    expect(
      screen.getByText("/", { selector: ".admin-ellipsis" }),
    ).toBeVisible();
    expect(remove).toBeDisabled();
    expect(remove).toHaveAttribute("title", "System pages cannot be deleted.");
  });

  it.each(["AUTHOR", "SUBSCRIBER"])("hides Delete from %s", async (role) => {
    auth.role = role;
    renderList(<ContentList {...props} onDeleteAction={vi.fn()} />);
    const menu = await openRowMenu("Home");

    expect(within(menu).queryByRole("button", { name: "Delete" })).toBeNull();
  });

  it("shows the default modified ordering and supports header and compact sorting", async () => {
    const onSortAction = vi.fn();
    const onSortFieldAction = vi.fn();
    const onApplyAction = vi.fn();
    renderList(
      <ContentList
        {...props}
        query={{
          values: new URLSearchParams(),
          onApplyAction,
          onSortAction,
          onSortFieldAction,
        }}
      />,
    );

    const modified = await screen.findByRole("columnheader", {
      name: /Last modified/,
    });
    expect(modified).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(screen.getByRole("button", { name: "Title" }));

    expect(onSortAction).toHaveBeenCalledWith("title");

    fireEvent.change(screen.getByRole("combobox", { name: "Sort by" }), {
      target: { value: "author" },
    });

    expect(onSortFieldAction).toHaveBeenCalledWith("author");

    const search = screen.getByRole("searchbox", { name: "Search" });
    const direction = screen.getByRole("button", {
      name: "Change sort direction",
    });
    expect(direction.closest("form")).toBe(search.closest("form"));
    fireEvent.click(direction);

    expect(onSortAction).toHaveBeenLastCalledWith("updatedAt");
    expect(onApplyAction).not.toHaveBeenCalled();
  });

  it("keeps pagination available below the listing", () => {
    const onPageAction = vi.fn();
    renderList(
      <ContentList
        {...props}
        pagination={{ page: 1, busy: false, hasNextPage: true, onPageAction }}
      />,
    );

    expect(
      screen.getByRole("navigation", { name: "Pages pagination" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(onPageAction).toHaveBeenCalledWith(2);
  });

  it("loads named taxonomy options and applies selections without losing search", async () => {
    const onApplyAction = vi.fn();
    renderList(
      <ContentList
        {...props}
        heading="Posts"
        query={{
          values: new URLSearchParams("q=homepage&status=DRAFT"),
          onApplyAction,
          onSortAction: vi.fn(),
          onSortFieldAction: vi.fn(),
        }}
      />,
    );

    const tag = await screen.findByRole("combobox", { name: "Tag" });
    expect(tag).toHaveTextContent("News tag");
    fireEvent.change(tag, { target: { value: "news-tag" } });

    const submitted = onApplyAction.mock.calls[0]?.[0] as FormData;
    expect(submitted.get("q")).toBe("homepage");
    expect(submitted.get("status")).toBe("DRAFT");
    expect(submitted.get("tag")).toBe("news-tag");
  });

  it("keeps pending and failed deletion in the dialog and allows retry", async () => {
    let reject: (error: Error) => void = () => undefined;
    const remove = vi.fn(
      () =>
        new Promise<void>((_, fail) => {
          reject = fail;
        }),
    );
    renderList(<ContentList {...props} onDeleteAction={remove} />);
    const menu = await openRowMenu("Home");
    fireEvent.click(within(menu).getByRole("button", { name: "Delete" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /Delete$/,
      }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /Delete$/,
      }),
    ).toBeDisabled();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /Delete$/,
      }),
    );
    expect(remove).toHaveBeenCalledExactlyOnceWith("page-1");
    await act(async () => {
      reject(new Error("Unable to delete page."));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to delete page.",
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    remove.mockResolvedValue(undefined);
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: /Delete$/,
        }),
      );
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows load failures instead of an empty state", () => {
    renderList(
      <ContentList {...props} items={[]} error="Unable to load pages." />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to load pages.",
    );
    expect(screen.queryByText("No items found.")).not.toBeInTheDocument();
  });

  it("requires confirmation and disables deletion while another item is pending", async () => {
    const onDelete = vi.fn();
    const view = renderList(
      <ContentList {...props} onDeleteAction={onDelete} />,
    );

    const menu = await openRowMenu("Home");
    fireEvent.click(within(menu).getByRole("button", { name: "Delete" }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /Delete$/,
      }),
    );
    expect(onDelete).toHaveBeenCalledExactlyOnceWith("page-1");
    view.rerender(
      <SWRConfig value={{ provider: () => new Map() }}>
        <ContentList {...props} onDeleteAction={onDelete} deletingId="page-1" />
      </SWRConfig>,
    );
    const pendingMenu = await openRowMenu("Home");
    expect(
      within(pendingMenu).getByRole("button", { name: "Delete" }),
    ).toBeDisabled();
  });

  it("selects rows for bulk deletion and clears the selection", async () => {
    const onDelete = vi.fn().mockResolvedValue(undefined);
    renderList(
      <ContentList
        {...props}
        items={[
          props.items[0],
          { ...props.items[0], id: "page-2", title: "About" },
        ]}
        onDeleteAction={onDelete}
      />,
    );

    fireEvent.click(
      await screen.findByRole("checkbox", { name: "Select Home" }),
    );
    const selectAll = screen.getByRole("checkbox", {
      name: "Select all rows on this page",
    });
    expect(selectAll).toHaveProperty("indeterminate", true);
    expect(screen.getByRole("status")).toHaveTextContent("1 selected");
    expect(screen.getByRole("row", { name: /Home/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Select all rows on this page" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent("2 selected");

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("confirms bulk deletion once for every selected row", async () => {
    const onDelete = vi.fn().mockResolvedValue(undefined);
    renderList(
      <ContentList
        {...props}
        items={[
          props.items[0],
          { ...props.items[0], id: "page-2", title: "About" },
        ]}
        onDeleteAction={onDelete}
      />,
    );

    fireEvent.click(
      await screen.findByRole("checkbox", {
        name: "Select all rows on this page",
      }),
    );
    fireEvent.click(
      screen
        .getAllByRole("button", { name: "Delete" })
        .find((button) => !button.hasAttribute("title"))!,
    );
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "You are about to delete 2 items.",
    );
    expect(onDelete).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: /Delete$/,
        }),
      );
    });

    expect(onDelete.mock.calls).toEqual([["page-1"], ["page-2"]]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

it("shows a scheduled date separately from record dates and hides a retained draft publication date", () => {
  const updatedAt = "2026-02-01T10:00:00.000Z";
  const scheduledAt = "2099-03-01T10:00:00.000Z";
  const retainedDate = "2025-04-01T10:00:00.000Z";

  renderList(
    <ContentList
      {...props}
      items={[
        {
          ...props.items[0],
          id: "scheduled",
          title: "Upcoming",
          status: "PUBLISHED",
          publicationState: "SCHEDULED",
          workingVersion: 0,
          publishedAt: scheduledAt,
          scheduledAt,
          updatedAt,
        },
        { ...props.items[0], publishedAt: retainedDate },
        {
          ...props.items[0],
          id: "live",
          title: "Live",
          status: "PUBLISHED",
          publicationState: "PUBLISHED",
          workingVersion: 0,
          publishedAt: retainedDate,
        },
      ]}
    />,
  );

  const upcomingRow = screen.getByRole("row", { name: /Upcoming/ });
  expect(upcomingRow).toHaveTextContent("Scheduled");
  expect(
    Array.from(
      upcomingRow.querySelectorAll<HTMLTimeElement>("td time"),
      (time) => time.dateTime,
    ),
  ).toEqual([scheduledAt, updatedAt]);
  const draftRow = screen.getByRole("row", { name: /Home/ });
  expect(draftRow).toHaveTextContent("Draft");
  expect(draftRow.querySelector("time")).toBeNull();
  expect(
    screen.getByRole("row", { name: /Live/ }).querySelector("time"),
  ).toHaveAttribute("datetime", retainedDate);
});

it("shows the persisted author name and a missing-author placeholder", async () => {
  renderList(
    <ContentList
      {...props}
      items={[
        { ...props.items[0], authorName: "Editorial Writer" },
        { ...props.items[0], id: "legacy", title: "Legacy page" },
      ]}
    />,
  );

  expect(
    await screen.findByRole("columnheader", { name: "Author" }),
  ).toBeVisible();
  expect(screen.getByRole("row", { name: /Editorial Writer/ })).toBeVisible();
  expect(screen.getByRole("row", { name: /Unassigned/ })).toBeVisible();
});

describe("ContentList bulk and duplicate actions", () => {
  const rows = [
    { ...props.items[0], workingVersion: 3 },
    { ...props.items[0], id: "page-2", title: "About", workingVersion: 5 },
  ];

  async function selectAllRows() {
    fireEvent.click(
      await screen.findByRole("checkbox", {
        name: "Select all rows on this page",
      }),
    );
  }

  it("publishes selected rows with their working versions after confirmation", async () => {
    const onBulkAction = vi.fn().mockResolvedValue({
      results: [
        { id: "page-1", outcome: "updated" },
        { id: "page-2", outcome: "updated" },
      ],
    });
    renderList(
      <ContentList {...props} items={rows} onBulkAction={onBulkAction} />,
    );

    await selectAllRows();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("2 selected items will be published.");
    expect(onBulkAction).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Publish" }));
    });

    expect(onBulkAction).toHaveBeenCalledWith({
      action: "publish",
      items: [
        { id: "page-1", expectedVersion: 3 },
        { id: "page-2", expectedVersion: 5 },
      ],
    });
    expect(await screen.findByText("2 updated.")).toBeVisible();
  });

  it("reports which items failed and why when a bulk request is partial", async () => {
    const onBulkAction = vi.fn().mockResolvedValue({
      results: [
        { id: "page-1", outcome: "updated" },
        { id: "page-2", outcome: "failed", code: "conflict" },
      ],
    });
    renderList(
      <ContentList {...props} items={rows} onBulkAction={onBulkAction} />,
    );

    await selectAllRows();
    fireEvent.click(screen.getByRole("button", { name: "Move to draft" }));
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "Move to draft",
        }),
      );
    });

    expect(
      await screen.findByText("1 could not be updated. 1 updated."),
    ).toBeVisible();
    expect(screen.getByRole("listitem")).toHaveTextContent(
      "About: The item changed after the list loaded",
    );
  });

  it("requires a tag before Add tag applies it to posts", async () => {
    const onBulkAction = vi.fn().mockResolvedValue({
      results: [{ id: "page-1", outcome: "updated" }],
    });
    renderList(
      <ContentList
        {...props}
        heading="Posts"
        items={rows}
        supportsTags
        onBulkAction={onBulkAction}
      />,
    );

    await selectAllRows();
    fireEvent.click(screen.getByRole("button", { name: "Add tag" }));
    const dialog = screen.getByRole("dialog");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Add tag" }));
    });

    expect(onBulkAction).not.toHaveBeenCalled();
    expect(
      await within(dialog).findByText("Choose a tag before adding it."),
    ).toBeVisible();

    fireEvent.change(within(dialog).getByRole("combobox", { name: "Tag" }), {
      target: { value: "taxonomy-id" },
    });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Add tag" }));
    });

    expect(onBulkAction).toHaveBeenCalledWith({
      action: "addTag",
      tagId: "taxonomy-id",
      items: [
        { id: "page-1", expectedVersion: 3 },
        { id: "page-2", expectedVersion: 5 },
      ],
    });
  });

  it("shows direct actions while protecting system pages", async () => {
    renderList(
      <ContentList
        {...props}
        pageTypes={{ home: "Home" }}
        items={[{ ...props.items[0], systemPage: true, canDelete: false }]}
        onDuplicateAction={vi.fn()}
        onDeleteAction={vi.fn()}
      />,
    );
    const row = (await screen.findByRole("link", { name: "Home" })).closest(
      "tr",
    );
    expect(row).not.toBeNull();

    if (!row) {
      return;
    }

    expect(within(row).getByRole("button", { name: "Edit" })).toBeEnabled();
    expect(
      within(row).getByRole("button", { name: "Duplicate" }),
    ).toBeDisabled();
    expect(
      await within(row).findByRole("button", { name: "Delete" }),
    ).toBeDisabled();
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    expect(router.push).toHaveBeenCalledWith("/admin/pages/page-1");
  });

  it("hides Add tag for pages", async () => {
    renderList(<ContentList {...props} items={rows} onBulkAction={vi.fn()} />);

    await selectAllRows();

    expect(
      screen.queryByRole("button", { name: "Add tag" }),
    ).not.toBeInTheDocument();
  });

  it("duplicates a row and opens the new draft in the editor", async () => {
    const onDuplicateAction = vi.fn().mockResolvedValue("copy-1");
    renderList(
      <ContentList
        {...props}
        items={rows}
        onDuplicateAction={onDuplicateAction}
      />,
    );

    const menu = await openRowMenu("Home");
    fireEvent.click(within(menu).getByRole("button", { name: "Duplicate" }));

    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith("/admin/pages/copy-1"),
    );
    expect(onDuplicateAction).toHaveBeenCalledWith("page-1");
  });

  it("keeps Duplicate disabled for system pages and explains why", async () => {
    renderList(
      <ContentList
        {...props}
        items={[{ ...rows[0], systemPage: true }]}
        onDuplicateAction={vi.fn()}
      />,
    );

    const menu = await openRowMenu("Home");

    const duplicate = within(menu).getByRole("button", { name: "Duplicate" });

    expect(duplicate).toBeDisabled();
    expect(duplicate).toHaveAttribute(
      "title",
      "System pages cannot be duplicated.",
    );
  });
});
