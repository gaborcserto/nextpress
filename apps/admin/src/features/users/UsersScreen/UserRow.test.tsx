import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AdminLocaleProvider } from "@/lib/i18n/admin-locale";
import { createAdminTranslations } from "@/lib/i18n/messages";

import { UserRow } from "./UserRow";

import type { UserRow as UserRecord } from "./UsersScreen.types";

const { session } = vi.hoisted(() => ({
  session: { current: "ada" as string | null },
}));
vi.mock("@/lib/auth/auth-client", () => ({
  useSession: () => ({
    data: session.current ? { user: { id: session.current } } : null,
  }),
}));

const baseUser: UserRecord = {
  id: "ada",
  name: "Ada Lovelace",
  email: "ada@example.test",
  emailVerified: true,
  roleName: "AUTHOR",
  createdAt: "2026-01-02T10:00:00.000Z",
  updatedAt: "2026-01-02T10:00:00.000Z",
  image: null,
  avatar: null,
  stats: { posts: 4, pages: 1, drafts: 2 },
};

function renderRow(user: UserRecord) {
  return render(
    <AdminLocaleProvider locale="en">
      <table>
        <tbody>
          <UserRow
            user={user}
            deleting={false}
            onEdit={vi.fn()}
            onDelete={vi.fn()}
            translate={createAdminTranslations("en")}
          />
        </tbody>
      </table>
    </AdminLocaleProvider>,
  );
}

describe("UserRow", () => {
  it("marks the signed-in user's own row with the localized You badge", () => {
    session.current = "ada";
    renderRow(baseUser);

    expect(screen.getByText("You")).toBeInTheDocument();
  });

  it("does not mark another account as You", () => {
    session.current = "someone-else";
    renderRow(baseUser);

    expect(screen.queryByText("You")).toBeNull();
  });

  it("links the name to the shared editor for that account", () => {
    session.current = "someone-else";
    renderRow(baseUser);

    expect(screen.getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute(
      "href",
      "/admin/users/ada/edit",
    );
  });

  it("links the published post count to the posts list filtered to that author and status", () => {
    session.current = "someone-else";
    renderRow(baseUser);

    const count = screen.getByRole("link", { name: /4/ });
    expect(count).toHaveTextContent("4");
    expect(count).toHaveAttribute(
      "href",
      "/admin/posts?authorId=ada&status=PUBLISHED",
    );
  });

  it("keeps the row's actions in the last cell", () => {
    session.current = "someone-else";
    renderRow(baseUser);

    const cells = screen.getAllByRole("cell");
    expect(cells).toHaveLength(6);
    expect(within(cells[5]).getAllByRole("button").length).toBeGreaterThan(0);
  });
});
