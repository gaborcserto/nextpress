import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AdminLocaleProvider } from "@/lib/i18n/admin-locale";
import { deferred } from "@/lib/testing/deferred.fixture";

import { TagMultiSelect } from "./TagMultiSelect";

import type { TagLoadOptionsFn, TagValue } from "./TagMultiSelect.types";

describe("TagMultiSelect", () => {
  it.each([
    {
      locale: "en",
      count: 1,
      summary: "1 tag selected",
      search: "Tag selector",
    },
    {
      locale: "en",
      count: 2,
      summary: "2 tags selected",
      search: "Tag selector",
    },
    {
      locale: "hu",
      count: 2,
      summary: "2 címke kiválasztva",
      search: "Címkeválasztó",
    },
  ] as const)(
    "announces $count selected tags in $locale",
    ({ locale, count, summary, search }) => {
      const tags = [
        { id: "tag-1", name: "News", slug: "news" },
        { id: "tag-2", name: "Events", slug: "events" },
      ];

      render(
        <AdminLocaleProvider locale={locale}>
          <TagMultiSelect
            value={tags.slice(0, count)}
            onChangeAction={vi.fn()}
            loadOptionsAction={async () => []}
            createTagAction={vi.fn()}
          />
        </AdminLocaleProvider>,
      );

      expect(screen.getByText(summary)).toHaveAttribute("aria-live", "polite");
      expect(screen.getByRole("combobox", { name: search })).toBeVisible();
      expect(screen.getByText("News")).toBeVisible();
    },
  );

  it.each([
    {
      locale: "en",
      removeLabelKey: "taxonomy.removeCategoryNamed",
      name: "Remove category Editing",
    },
    {
      locale: "hu",
      removeLabelKey: "taxonomy.removeCategoryNamed",
      name: "Editing kategória eltávolítása",
    },
    {
      locale: "en",
      removeLabelKey: undefined,
      name: "Remove tag Editing",
    },
  ] as const)(
    "names a selected category's remove button as a category, and a tag's as a tag ($locale)",
    ({ locale, removeLabelKey, name }) => {
      render(
        <AdminLocaleProvider locale={locale}>
          <TagMultiSelect
            value={[{ id: "category-1", name: "Editing", slug: "editing" }]}
            onChangeAction={vi.fn()}
            loadOptionsAction={async () => []}
            removeLabelKey={removeLabelKey}
          />
        </AdminLocaleProvider>,
      );

      expect(screen.getByRole("button", { name })).toBeVisible();
    },
  );

  it("reports search failures instead of offering creation from incomplete results", async () => {
    const createTag = vi.fn();
    render(
      <TagMultiSelect
        value={[]}
        onChangeAction={vi.fn()}
        loadOptionsAction={async () => {
          throw new Error("offline");
        }}
        createTagAction={createTag}
      />,
    );
    const input = screen.getByRole("combobox", { name: "Tag selector" });
    fireEvent.change(input, { target: { value: "news" } });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to search tags.",
    );
    fireEvent.keyDown(input, { key: "Enter" });
    expect(createTag).not.toHaveBeenCalled();
  });
  it("selects a search result by pointer", async () => {
    const tag = { id: "tag-1", name: "News", slug: "news" };
    const onChange = vi.fn();
    render(
      <TagMultiSelect
        value={[]}
        onChangeAction={onChange}
        loadOptionsAction={async () => [tag]}
        createTagAction={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByRole("combobox", { name: "Tag selector" }), {
      target: { value: "ne" },
    });
    const option = await screen.findByRole("option", { name: "News" });
    await waitFor(() => expect(option).not.toBeDisabled());
    fireEvent.click(option);
    expect(onChange).toHaveBeenCalledExactlyOnceWith([tag]);
  });

  it("navigates suggestions without moving input focus and adds the active tag", async () => {
    const news = { id: "news", name: "News", slug: "news" };
    const newsletter = { id: "letter", name: "Newsletter", slug: "newsletter" };
    const onChange = vi.fn();
    render(
      <TagMultiSelect
        value={[news]}
        onChangeAction={onChange}
        loadOptionsAction={async () => [news, newsletter]}
      />,
    );
    const input = screen.getByRole("combobox", { name: "Tag selector" });
    input.focus();
    fireEvent.change(input, { target: { value: "news" } });

    const option = await screen.findByRole("option", { name: "Newsletter" });
    expect(screen.queryByRole("option", { name: /^News$/ })).toBeNull();
    expect(screen.getByRole("listbox")).toHaveAttribute(
      "id",
      input.getAttribute("aria-controls"),
    );

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-activedescendant", option.id);
    expect(option).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-activedescendant");
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith([news, newsletter]);
    expect(input).toHaveFocus();
  });

  it("prevents duplicate creation and reports failure", async () => {
    let rejectRequest: (error: Error) => void = () => undefined;
    const createTag = vi.fn().mockReturnValue(
      new Promise((_, reject) => {
        rejectRequest = reject;
      }),
    );
    render(
      <TagMultiSelect
        value={[]}
        onChangeAction={vi.fn()}
        loadOptionsAction={async () => []}
        createTagAction={createTag}
      />,
    );
    const input = screen.getByRole("combobox", { name: "Tag selector" });
    fireEvent.change(input, { target: { value: "x" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(createTag).toHaveBeenCalledExactlyOnceWith("x");
    expect(input).toHaveAttribute("readonly");
    rejectRequest(new Error("offline"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to create tag.",
    );
    expect(input).not.toHaveAttribute("readonly");
  });

  it("aborts superseded and unmounted tag searches and ignores late results", async () => {
    vi.useFakeTimers();

    try {
      const first = deferred<TagValue[]>();
      const second = deferred<TagValue[]>();
      const loadOptions = vi
        .fn<TagLoadOptionsFn>()
        .mockReturnValueOnce(first.promise)
        .mockResolvedValueOnce([{ id: "new", name: "Newest", slug: "newest" }])
        .mockReturnValueOnce(second.promise);
      const { unmount } = render(
        <TagMultiSelect
          value={[]}
          onChangeAction={vi.fn()}
          loadOptionsAction={loadOptions}
          createTagAction={vi.fn()}
        />,
      );

      const input = screen.getByRole("combobox", { name: "Tag selector" });
      fireEvent.change(input, { target: { value: "old" } });
      await act(async () => vi.advanceTimersByTimeAsync(200));
      const oldSignal = loadOptions.mock.calls[0]?.[1];

      fireEvent.change(input, { target: { value: "new" } });
      await act(async () => vi.advanceTimersByTimeAsync(200));
      await act(async () =>
        first.resolve([{ id: "old", name: "Older", slug: "older" }]),
      );

      expect(oldSignal?.aborted).toBe(true);
      expect(screen.getByRole("option", { name: "Newest" })).toBeVisible();
      expect(
        screen.queryByRole("option", { name: "Older" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();

      fireEvent.change(input, { target: { value: "next" } });
      await act(async () => vi.advanceTimersByTimeAsync(200));
      const pendingSignal = loadOptions.mock.calls[2]?.[1];

      unmount();
      await act(async () =>
        second.reject(new DOMException("Aborted", "AbortError")),
      );

      expect(pendingSignal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
