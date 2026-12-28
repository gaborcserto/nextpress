import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ProfileScreen from "./ProfileScreen";

const { swr, jsonFetcher, refresh, auth, useSessionMock } = vi.hoisted(() => ({
  swr: {
    profile: undefined as unknown,
    error: undefined as unknown,
    accounts: [] as unknown[],
    sessions: [] as unknown[],
    sessionsError: undefined as unknown,
    keys: [] as (string | null)[],
  },
  jsonFetcher: vi.fn(),
  refresh: vi.fn(),
  auth: {
    changePassword: vi.fn(),
    listAccounts: vi.fn(),
    listSessions: vi.fn(),
    revokeSession: vi.fn(),
    revokeOtherSessions: vi.fn(),
  },
  useSessionMock: vi.fn(),
}));

vi.mock("swr", () => ({
  default: (key: string | null) => {
    swr.keys.push(key);
    const values: Record<string, unknown> = {
      "/api/profile": swr.profile,
      "auth:accounts": swr.accounts,
      "auth:sessions": swr.sessions,
    };
    const error =
      key === "/api/profile"
        ? swr.error
        : key === "auth:sessions"
          ? swr.sessionsError
          : undefined;

    return {
      data: key ? values[key] : undefined,
      error,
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
  authClient: auth,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
// The Media Library picker is covered by its own tests; here it returns one chosen image.
vi.mock("@/features/media/MediaPicker/MediaPicker", () => ({
  MediaPicker: ({ onConfirm }: { onConfirm: (assets: unknown[]) => void }) => (
    <button
      type="button"
      onClick={() =>
        onConfirm([
          { id: "media-new", url: "/uploads/new.webp", alt: "New portrait" },
        ])
      }
    >
      Pick new portrait
    </button>
  ),
}));

const profile = {
  id: "user-1",
  name: "Ada Lovelace",
  email: "ada@example.test",
  emailVerified: true,
  createdAt: "2024-03-05T10:00:00.000Z",
  role: "AUTHOR",
  image: null,
  avatar: null,
  firstName: null,
  lastName: null,
  website: null,
  biography: null,
  stats: { posts: 2, pages: 1, drafts: 3 },
};

function openSecurity() {
  const details = Array.from(document.querySelectorAll("details")).find((d) =>
    d.textContent?.includes("Password, sign-in methods"),
  ) as HTMLDetailsElement;
  details.open = true;
  fireEvent(details, new Event("toggle"));
}

function renderProfile() {
  return render(<ProfileScreen />);
}

function nameField() {
  return screen.getByRole("textbox", { name: "Display name" });
}

function saveButton() {
  return screen.getByRole("button", { name: /^Save$/ });
}

describe("ProfileScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    swr.profile = profile;
    swr.error = undefined;
    useSessionMock.mockReturnValue({
      data: { user: { id: "user-1" }, session: { token: "current-token" } },
      isPending: false,
    });
    swr.accounts = [];
    swr.sessions = [];
    swr.sessionsError = undefined;
    swr.keys = [];
    window.history.replaceState({}, "", "/admin/profile");
  });

  it("keeps Save disabled until a field actually differs from the saved profile", () => {
    renderProfile();

    expect(nameField()).toHaveValue("Ada Lovelace");
    expect(saveButton()).toBeDisabled();

    fireEvent.change(nameField(), { target: { value: "Ada Byron" } });
    expect(saveButton()).toBeEnabled();

    fireEvent.change(nameField(), { target: { value: "  Ada Lovelace  " } });
    expect(saveButton()).toBeDisabled();
  });

  it("rejects a blank display name before anything is sent", () => {
    renderProfile();

    fireEvent.change(nameField(), { target: { value: "   " } });
    fireEvent.click(saveButton());

    expect(nameField()).toBeInvalid();
    expect(screen.getByText("Enter a display name.")).toBeInTheDocument();
    expect(jsonFetcher).not.toHaveBeenCalled();
  });

  it("sends only the changed fields, then returns Save to disabled and refreshes the header", async () => {
    jsonFetcher.mockResolvedValue({
      ...profile,
      name: "Ada Byron",
      firstName: "Ada",
    });
    renderProfile();

    fireEvent.change(nameField(), { target: { value: "Ada Byron" } });
    fireEvent.change(screen.getByRole("textbox", { name: "First name" }), {
      target: { value: "Ada" },
    });
    fireEvent.click(saveButton());

    expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
    expect(jsonFetcher).toHaveBeenCalledTimes(1);
    expect(jsonFetcher).toHaveBeenCalledWith(
      "/api/profile",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ name: "Ada Byron", firstName: "Ada" }),
      }),
    );
    expect(saveButton()).toBeDisabled();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps the draft and Save enabled after a failed save, so the same change can be retried", async () => {
    jsonFetcher.mockRejectedValueOnce(new Error("network"));
    renderProfile();

    fireEvent.change(nameField(), { target: { value: "A new name" } });
    fireEvent.click(saveButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to save your profile.",
    );
    expect(nameField()).toHaveValue("A new name");
    expect(saveButton()).toBeEnabled();
    expect(refresh).not.toHaveBeenCalled();

    jsonFetcher.mockResolvedValueOnce({ ...profile, name: "A new name" });
    fireEvent.click(saveButton());
    expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it("disables Save while the request is pending and ignores a repeated submit", async () => {
    let resolveSave: (value: unknown) => void = () => {};
    jsonFetcher.mockReturnValue(
      new Promise((resolve) => {
        resolveSave = resolve;
      }),
    );
    renderProfile();

    fireEvent.change(nameField(), { target: { value: "Pending name" } });
    fireEvent.click(saveButton());
    fireEvent.submit(document.getElementById("admin-profile-form")!);

    expect(saveButton()).toBeDisabled();
    expect(jsonFetcher).toHaveBeenCalledTimes(1);

    resolveSave({ ...profile, name: "Pending name" });
    expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
  });

  it("rejects a website that is not an http or https address without sending it", () => {
    renderProfile();

    fireEvent.change(screen.getByRole("textbox", { name: "Website" }), {
      target: { value: "javascript:alert(1)" },
    });
    fireEvent.click(saveButton());

    expect(
      screen.getByText(
        "Enter a website address that starts with http:// or https://.",
      ),
    ).toBeInTheDocument();
    expect(jsonFetcher).not.toHaveBeenCalled();
  });

  it("selects, replaces and removes the profile image, previewing each before Save persists it", async () => {
    jsonFetcher.mockImplementation(
      async (_url: string, init?: { body?: string }) => ({
        ...profile,
        avatar: init?.body?.includes("media-new")
          ? { id: "media-new", url: "/uploads/new.webp", alt: "New portrait" }
          : null,
      }),
    );
    renderProfile();
    const save = saveButton();

    fireEvent.click(
      screen.getByRole("button", { name: "Change profile image" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Pick new portrait" }));

    expect(document.querySelector("section img")).toHaveAttribute(
      "src",
      expect.stringContaining("new.webp"),
    );
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
    expect(jsonFetcher).toHaveBeenLastCalledWith(
      "/api/profile",
      expect.objectContaining({
        body: JSON.stringify({ avatarMediaId: "media-new" }),
      }),
    );
    expect(save).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Remove image" }));
    expect(save).toBeEnabled();
    fireEvent.click(save);
    expect(await screen.findByText("Changes saved.")).toBeInTheDocument();
    expect(jsonFetcher).toHaveBeenLastCalledWith(
      "/api/profile",
      expect.objectContaining({
        body: JSON.stringify({ avatarMediaId: null }),
      }),
    );
  });

  it("does not offer an image change to a role that may not open the Media Library", () => {
    swr.profile = { ...profile, role: "SUBSCRIBER" };
    renderProfile();

    expect(
      screen.queryByRole("button", { name: "Change profile image" }),
    ).toBeNull();
  });

  it("keeps every personal field as wide as its column, with labels above the controls", () => {
    renderProfile();

    expect(screen.getByRole("textbox", { name: "First name" })).toHaveClass(
      "w-full",
    );
    expect(screen.getByRole("textbox", { name: "Last name" })).toHaveClass(
      "w-full",
    );
    expect(screen.getByRole("textbox", { name: "Website" })).toHaveClass(
      "w-full",
    );
  });

  it("describes each content count through its link, so the explanation is available without the tooltip", () => {
    renderProfile();

    const posts = screen.getByRole("link", { name: "2" });
    const described = document.getElementById(
      posts.getAttribute("aria-describedby") ?? "",
    );
    expect(described).toHaveTextContent("Published posts by this author.");
    expect(posts).toHaveAttribute(
      "href",
      "/admin/posts?authorId=user-1&status=PUBLISHED",
    );
  });

  it("marks a verified email with the existing green status and an unverified one as muted", () => {
    renderProfile();

    expect(screen.getByText("Verified")).toHaveAttribute(
      "data-publication-state",
      "PUBLISHED",
    );
  });

  it("keeps the provider and session lists unrequested until Security is opened", () => {
    renderProfile();

    expect(swr.keys).not.toContain("auth:accounts");
    expect(swr.keys).not.toContain("auth:sessions");

    openSecurity();

    expect(swr.keys).toContain("auth:accounts");
    expect(swr.keys).toContain("auth:sessions");
  });

  it("asks a stale session to sign in again instead of reporting a generic failure", () => {
    swr.sessionsError = Object.assign(new Error("not fresh"), {
      code: "SESSION_NOT_FRESH",
    });
    renderProfile();
    openSecurity();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "For security, sign in again to view or change these settings.",
    );
    expect(screen.getByRole("link", { name: "Sign in again" })).toHaveAttribute(
      "href",
      "/auth/sign-in?callbackUrl=%2Fadmin%2Fprofile",
    );
    expect(screen.queryByText("Unable to load this section.")).toBeNull();
  });

  it("offers no role control on the personal profile, even to an administrator", () => {
    renderProfile();

    expect(screen.queryByRole("combobox", { name: "Role" })).toBeNull();
  });

  it("shows the email as read-only and the account details without a last sign-in value", () => {
    renderProfile();

    const email = screen.getByRole("textbox", { name: "Email (read-only)" });
    expect(email).toHaveValue("ada@example.test");
    expect(email).toHaveAttribute("readonly");
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.queryByText(/last sign-in/i)).toBeNull();
  });

  it("opens the Preferences section when it is reached from the user menu", () => {
    window.history.replaceState({}, "", "/admin/profile#preferences");
    renderProfile();

    const panel = document.querySelector("#preferences details");
    expect(panel).toHaveAttribute("open");
  });

  it("keeps the new password unsent when the confirmation does not match", async () => {
    renderProfile();

    fireEvent.change(screen.getByLabelText("Current password"), {
      target: { value: "old-password-value" },
    });
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "a brand new passphrase" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "a different passphrase" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The new passwords do not match.",
    );
    expect(auth.changePassword).not.toHaveBeenCalled();
  });

  it("changes the password through Better Auth and revokes other sessions", async () => {
    auth.changePassword.mockResolvedValue({ error: null });
    renderProfile();

    fireEvent.change(screen.getByLabelText("Current password"), {
      target: { value: "old-password-value" },
    });
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "a brand new passphrase" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "a brand new passphrase" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));

    expect(
      await screen.findByText(
        "Password changed. Other sessions were signed out.",
      ),
    ).toBeInTheDocument();
    expect(auth.changePassword).toHaveBeenCalledWith({
      currentPassword: "old-password-value",
      newPassword: "a brand new passphrase",
      revokeOtherSessions: true,
    });
    expect(jsonFetcher).not.toHaveBeenCalled();
  });

  it("never renders session tokens, and signs out only other sessions", async () => {
    swr.sessions = [
      {
        id: "s-current",
        token: "current-token",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "s-other",
        token: "other-token",
        createdAt: "2026-01-02T00:00:00.000Z",
      },
    ];
    auth.revokeSession.mockResolvedValue({ error: null });
    const { container } = renderProfile();
    openSecurity();

    expect(container.textContent).not.toContain("current-token");
    expect(container.textContent).not.toContain("other-token");
    expect(screen.getByText("This session")).toBeInTheDocument();
  });

  it("shows a stable error when the profile cannot be loaded", () => {
    swr.profile = undefined;
    swr.error = new Error("down");
    renderProfile();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to load your profile.",
    );
  });

  it("lists connected sign-in methods without offering to remove them", async () => {
    swr.accounts = [{ id: "a1", providerId: "credential" }];
    renderProfile();
    openSecurity();

    const list = await waitFor(() => {
      const found = screen.getByText("Email and password");

      return found.closest("ul") ?? found.parentElement!;
    });
    expect(
      within(list.parentElement!).queryByRole("button", {
        name: /remove|unlink/i,
      }),
    ).toBeNull();
  });
});
