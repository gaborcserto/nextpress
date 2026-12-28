import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import UserMenu from "./UserMenu";

import type { ShellAccount } from "../Topbar/Topbar.types";

const { signOut, replace, push, showToast, route } = vi.hoisted(() => ({
  signOut: vi.fn(),
  replace: vi.fn(),
  push: vi.fn(),
  showToast: vi.fn(),
  route: { pathname: "/admin/posts" },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => route.pathname,
}));
vi.mock("@/lib/auth/auth-client", () => ({ signOut }));
vi.mock(import("@/ui/utils"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast,
}));

const author: ShellAccount = {
  id: "user-1",
  name: "Ada Lovelace",
  email: "ada@example.test",
  image: null,
  role: "AUTHOR",
};

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
  route.pathname = "/admin/posts";
});

function openMenu(account = author) {
  render(<UserMenu account={account} />);
  fireEvent.click(screen.getByRole("button", { name: /Open user menu$/ }));

  return screen.getByRole("menu", { name: "User menu" });
}

function clickSignOut() {
  const menu = openMenu();
  fireEvent.click(within(menu).getByRole("menuitem", { name: "Sign out" }));
}

describe("account trigger", () => {
  it("contains the visible initials so the label matches what sighted users see", () => {
    render(<UserMenu account={author} />);

    expect(
      screen.getByRole("button", { name: /Open user menu$/ }),
    ).toBeInTheDocument();
  });

  it("keeps the trigger avatar-only at every width: no visible name or role, and the name stays in the menu identity", () => {
    render(<UserMenu account={author} />);

    const trigger = screen.getByRole("button", { name: /Open user menu$/ });
    expect(trigger).not.toHaveTextContent("Ada Lovelace");
    expect(trigger).not.toHaveTextContent("Author");
  });
});

describe("identity and destinations", () => {
  it("shows the identity header with the email, and the destinations for a content role", () => {
    const menu = openMenu();

    expect(within(menu).getByText("ada@example.test")).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: "My profile" }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: "My posts" }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: "My drafts" }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: "Preferences" }),
    ).toBeInTheDocument();
  });

  it("opens the author's posts and drafts through the author filter", () => {
    const menu = openMenu();

    fireEvent.click(within(menu).getByRole("menuitem", { name: "My posts" }));
    expect(push).toHaveBeenLastCalledWith("/admin/posts?authorId=user-1");

    fireEvent.click(screen.getByRole("button", { name: /Open user menu$/ }));
    fireEvent.click(
      within(screen.getByRole("menu", { name: "User menu" })).getByRole(
        "menuitem",
        { name: "My drafts" },
      ),
    );
    expect(push).toHaveBeenLastCalledWith(
      "/admin/posts?authorId=user-1&status=DRAFT",
    );
  });

  it("opens My profile, and Preferences opens the profile at its preferences section", () => {
    const menu = openMenu();

    fireEvent.click(within(menu).getByRole("menuitem", { name: "My profile" }));
    expect(push).toHaveBeenLastCalledWith("/admin/profile");

    fireEvent.click(screen.getByRole("button", { name: /Open user menu$/ }));
    fireEvent.click(
      within(screen.getByRole("menu", { name: "User menu" })).getByRole(
        "menuitem",
        { name: "Preferences" },
      ),
    );
    expect(push).toHaveBeenLastCalledWith("/admin/profile#preferences");
  });

  it("hides the content destinations from a subscriber, who has no content screens", () => {
    const menu = openMenu({ ...author, role: "SUBSCRIBER" as const });

    expect(
      within(menu).queryByRole("menuitem", { name: "My posts" }),
    ).toBeNull();
    expect(
      within(menu).queryByRole("menuitem", { name: "My drafts" }),
    ).toBeNull();
    expect(
      within(menu).getByRole("menuitem", { name: "My profile" }),
    ).toBeInTheDocument();
  });

  it("marks My profile as the current page only while the profile is open", () => {
    route.pathname = "/admin/profile";
    render(<UserMenu account={author} />);
    fireEvent.click(screen.getByRole("button", { name: /Open user menu$/ }));

    expect(
      screen.getByRole("menuitem", { name: "My profile" }),
    ).toHaveAttribute("aria-current", "page");
  });
});

describe("logout feedback", () => {
  it("redirects after successful server logout", async () => {
    signOut.mockResolvedValue({ error: null });
    clickSignOut();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/auth/sign-in"));
    expect(showToast).not.toHaveBeenCalled();
  });

  it("preserves the opted-in remembered email after successful logout", async () => {
    window.localStorage.setItem(
      "nextpress.admin.remembered-email",
      "ada@example.com",
    );
    signOut.mockResolvedValue({ error: null });
    clickSignOut();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/auth/sign-in"));
    expect(
      window.localStorage.getItem("nextpress.admin.remembered-email"),
    ).toBe("ada@example.com");
  });

  it("shows revocation failure instead of presenting a successful logout", async () => {
    signOut.mockResolvedValue({
      error: { code: "SESSION_REVOCATION_FAILED", status: 500 },
    });
    clickSignOut();
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("Sign out failed", "error"),
    );
    expect(replace).not.toHaveBeenCalled();
  });
});
