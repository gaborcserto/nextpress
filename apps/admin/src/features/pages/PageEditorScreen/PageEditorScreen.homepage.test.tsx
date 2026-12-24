import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { editorState, replace } = vi.hoisted(() => ({
  editorState: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
}));
vi.mock("./PageEditorScreen.hooks", () => ({ usePageEditor: editorState }));
vi.mock("@/features/content/private-drafts/PrivateDraftBoundary", () => ({
  PrivateDraftBoundary: ({ children }: { children: unknown }) => children,
}));
vi.mock("../PageForm", () => ({
  PageForm: () => <p>Page form</p>,
}));
vi.mock("@/features/homepage/HomepageEditor/HomepageEditor", () => ({
  HomepageEditor: () => <p>Homepage editor</p>,
}));

import PageEditorScreen from "./PageEditorScreen";

const homepageRecord = {
  id: "home-1",
  type: "HOME",
  title: "Home",
  workingVersion: 1,
};

describe("PageEditorScreen for the Homepage record", () => {
  beforeEach(() => {
    replace.mockReset();
    editorState.mockReturnValue({
      isEdit: true,
      item: homepageRecord,
      isLoading: false,
      notFound: false,
      error: null,
      saving: false,
      handleSubmit: vi.fn(),
    });
  });

  it("forwards the Homepage opened from the Pages route to the dedicated Homepage editor", () => {
    render(<PageEditorScreen id="home-1" />);

    expect(replace).toHaveBeenCalledWith("/admin/homepage");
    expect(screen.queryByText("Page form")).not.toBeInTheDocument();
    expect(screen.queryByText("Homepage editor")).not.toBeInTheDocument();
  });

  it("renders the dedicated Homepage editor on the Homepage route without forwarding it", () => {
    render(<PageEditorScreen id="home-1" homepageEditor />);

    expect(screen.getByText("Homepage editor")).toBeVisible();
    expect(screen.queryByText("Page form")).not.toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
