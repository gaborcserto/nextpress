import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AdminLocaleProvider } from "@/lib/i18n/admin-locale";

import { EditorActions } from "./EditorActions";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/admin/pages",
  useSearchParams: () => new URLSearchParams(),
}));

const publication = { status: "DRAFT", publishedAt: null } as const;

function renderActions(saveDisabled: boolean, submitLabel: string) {
  return render(
    <AdminLocaleProvider locale="en">
      <form id="admin-content-editor">
        <EditorActions
          publication={publication as never}
          saveStatus=""
          submitLabel={submitLabel}
          saveDisabled={saveDisabled}
          saving={false}
          privateDraft={null}
          preview={null}
          onCancelAction={vi.fn()}
        />
      </form>
    </AdminLocaleProvider>,
  );
}

describe("editor submit control", () => {
  it("disables Save for an existing record with no unsaved changes", () => {
    renderActions(true, "Save");

    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("keeps Save enabled when the record has changes", () => {
    renderActions(false, "Save");

    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("never disables Create for a new record, which the caller leaves ungated", () => {
    renderActions(false, "Create");

    expect(screen.getByRole("button", { name: "Create" })).toBeEnabled();
  });
});
