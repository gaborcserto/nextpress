import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiRequestError } from "@/lib/api/client";

import { UserEditScreen } from "./UserEditScreen";

const { swr, jsonFetcher, refresh, useSessionMock } = vi.hoisted(() => ({
  swr: {} as Record<string, { data?: unknown; error?: unknown }>,
  jsonFetcher: vi.fn(),
  refresh: vi.fn(),
  useSessionMock: vi.fn(),
}));

vi.mock("swr", () => ({
  default: (key: string | null) => {
    const entry = key ? swr[key] : undefined;

    return {
      data: entry?.data,
      error: entry?.error,
      isLoading: false,
      mutate: vi.fn(),
    };
  },
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  jsonFetcher,
}));
vi.mock("@/lib/auth/auth-client", () => ({
  useSession: useSessionMock,
  authClient: {
    listAccounts: vi.fn(),
    listSessions: vi.fn(),
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const otherProfile = {
  id: "other-user",
  name: "Other Writer",
  email: "writer@example.test",
  emailVerified: false,
  createdAt: "2024-02-03T09:00:00.000Z",
  role: "AUTHOR",
  image: null,
  avatar: null,
  firstName: null,
  lastName: null,
  website: null,
  biography: null,
  stats: { posts: 0, pages: 0, drafts: 0 },
};

const selfProfile = {
  ...otherProfile,
  id: "admin-self",
  name: "Admin Person",
  role: "ADMIN",
};

const otherKey = "/api/admin/users/other-user/profile";
const roleKey = "/api/admin/users/other-user/role";

function renderEditor(id: string) {
  return render(<UserEditScreen id={id} />);
}

describe("UserEditScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();

    for (const key of Object.keys(swr)) {
      delete swr[key];
    }

    swr["/api/profile"] = { data: selfProfile };
    swr[otherKey] = { data: otherProfile };
    useSessionMock.mockReturnValue({
      data: { user: { id: "admin-self" }, session: { token: "t" } },
      isPending: false,
    });
  });

  it("lets an administrator change another account's role, and saves only when Save is pressed", async () => {
    jsonFetcher.mockResolvedValue({});
    renderEditor("other-user");

    expect(
      screen.getByRole("heading", { name: "Edit user" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Security")).toBeNull();
    expect(screen.queryByText("Preferences")).toBeNull();

    const save = screen.getByRole("button", { name: /^Save$/ });
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Role"), {
      target: { value: "EDITOR" },
    });
    expect(save).toBeEnabled();
    expect(jsonFetcher).not.toHaveBeenCalled();

    fireEvent.click(save);

    expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
    expect(jsonFetcher).toHaveBeenCalledTimes(1);
    expect(jsonFetcher).toHaveBeenCalledWith(
      roleKey,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ role: "EDITOR" }),
      }),
    );
    expect(save).toBeDisabled();
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps the chosen role and Save enabled when the role update fails", async () => {
    jsonFetcher.mockRejectedValueOnce(new Error("forbidden"));
    renderEditor("other-user");

    fireEvent.change(screen.getByLabelText("Role"), {
      target: { value: "SUBSCRIBER" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to save the role.",
    );
    expect(screen.getByLabelText("Role")).toHaveValue("SUBSCRIBER");
    expect(screen.getByRole("button", { name: /^Save$/ })).toBeEnabled();
  });

  it("reports a partial save: the failed section is named, the saved one is kept, and no full success is claimed", async () => {
    jsonFetcher
      .mockRejectedValueOnce(new Error("profile rejected"))
      .mockResolvedValueOnce({});
    renderEditor("other-user");

    fireEvent.change(screen.getByRole("textbox", { name: "First name" }), {
      target: { value: "Olga" },
    });
    fireEvent.change(screen.getByLabelText("Role"), {
      target: { value: "EDITOR" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));

    expect(
      await screen.findByText(
        "Some changes were saved. Review the rest and try again.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to save your profile.",
    );
    expect(screen.queryByText("Changes saved.")).toBeNull();
    expect(screen.getByLabelText("Role")).toHaveValue("EDITOR");
    expect(screen.getByRole("textbox", { name: "First name" })).toHaveValue(
      "Olga",
    );
    expect(screen.getByRole("button", { name: /^Save$/ })).toBeEnabled();
  });

  it("disables Save while the role update is pending and prevents a duplicate submission", async () => {
    let resolveRole: (value: unknown) => void = () => {};
    jsonFetcher.mockReturnValue(
      new Promise((resolve) => {
        resolveRole = resolve;
      }),
    );
    renderEditor("other-user");

    fireEvent.change(screen.getByLabelText("Role"), {
      target: { value: "ADMIN" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));
    fireEvent.submit(document.getElementById("admin-profile-form")!);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Save$/ })).toBeDisabled(),
    );
    expect(jsonFetcher).toHaveBeenCalledTimes(1);
    resolveRole({});
    expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
  });

  it("opens the shared editor for the signed-in user's own row, with the existing role control and Back to users", () => {
    renderEditor("admin-self");

    expect(
      screen.getByRole("heading", { name: "My profile" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Display name" })).toHaveValue(
      "Admin Person",
    );
    expect(screen.getByLabelText("Role")).toHaveValue("ADMIN");
    expect(screen.getByRole("link", { name: "Back to users" })).toHaveAttribute(
      "href",
      "/admin/users",
    );
    expect(screen.getByText("Security")).toBeInTheDocument();
  });

  it("shows the loading state while the account is still being read", () => {
    swr[otherKey] = {};
    renderEditor("other-user");

    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  });

  it("reports an unknown account instead of an empty editor", () => {
    swr[otherKey] = { error: new ApiRequestError("User not found", 404) };
    renderEditor("other-user");

    expect(screen.getByRole("alert")).toHaveTextContent("Account not found.");
    expect(screen.queryByRole("button", { name: /^Save$/ })).toBeNull();
  });

  it("reports a failed account read as a load error, not as a missing account", () => {
    swr[otherKey] = { error: new Error("network") };
    renderEditor("other-user");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to load the account.",
    );
    expect(screen.queryByText("Account not found.")).toBeNull();
  });
});
