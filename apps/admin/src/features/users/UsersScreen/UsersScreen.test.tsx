import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import UsersScreen from "./UsersScreen";

const { useUsersScreenMock, createUserMock } = vi.hoisted(() => ({
  useUsersScreenMock: vi.fn(),
  createUserMock: vi.fn(),
}));

vi.mock("./UsersScreen.hooks", () => ({
  useUsersScreen: useUsersScreenMock,
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/auth/auth-client", () => ({
  useSession: () => ({ data: { user: { id: "newer" } }, isPending: false }),
}));

describe("UsersScreen creation form", () => {
  beforeEach(() => {
    createUserMock.mockReset();
    useUsersScreenMock.mockReturnValue({
      users: [],
      loading: false,
      error: null,
      creating: false,
      createForm: { email: "", name: "", role: "SUBSCRIBER", password: "" },
      setCreateForm: vi.fn(),
      createUser: createUserMock,
      createError: null,
      clearCreateError: vi.fn(),
      editingId: null,
      editingRole: "SUBSCRIBER",
      setEditingRole: vi.fn(),
      savingRoleId: null,
      startEdit: vi.fn(),
      cancelEdit: vi.fn(),
      saveRole: vi.fn(),
      deletingId: null,
      deleteUser: vi.fn(),
    });
  });

  it("submits user creation from a required email form", () => {
    render(<UsersScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Add user" }));
    const submit = screen.getByRole("button", { name: "Create user" });
    const email = screen.getByLabelText("Email");

    expect(email).toBeRequired();
    fireEvent.submit(submit.closest("form")!);

    expect(createUserMock).toHaveBeenCalledOnce();
  });

  it("keeps the integrated search toolbar and existing sortable user headers", () => {
    useUsersScreenMock.mockReturnValue({
      users: [
        {
          id: "newer",
          name: "Newer",
          email: "newer@example.com",
          emailVerified: true,
          roleName: "EDITOR",
          createdAt: "2026-02-01T00:00:00.000Z",
          updatedAt: "2026-02-01T00:00:00.000Z",
          image: null,
          avatar: null,
          stats: { posts: 3, pages: 0, drafts: 1 },
        },
        {
          id: "older",
          name: "Older",
          email: "older@example.com",
          emailVerified: false,
          roleName: "AUTHOR",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          image: null,
          avatar: null,
          stats: { posts: 0, pages: 0, drafts: 0 },
        },
      ],
      loading: false,
      error: null,
      creating: false,
      createForm: { email: "", name: "", role: "SUBSCRIBER", password: "" },
      setCreateForm: vi.fn(),
      createUser: createUserMock,
      createError: null,
      clearCreateError: vi.fn(),
      deletingId: null,
      deleteUser: vi.fn(),
    });
    render(<UsersScreen />);

    expect(screen.getByRole("search")).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: /Created/ }),
    ).toHaveAttribute("aria-sort", "descending");
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Newer");

    fireEvent.change(screen.getByRole("combobox", { name: "Role" }), {
      target: { value: "AUTHOR" },
    });
    expect(screen.queryByText("Newer")).not.toBeInTheDocument();
    expect(screen.getByText("Older")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Verified" }), {
      target: { value: "true" },
    });
    expect(screen.queryByText("Older")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Account" }));

    expect(
      screen.getByRole("columnheader", { name: /Account/ }),
    ).toHaveAttribute("aria-sort", "ascending");
  });
});
