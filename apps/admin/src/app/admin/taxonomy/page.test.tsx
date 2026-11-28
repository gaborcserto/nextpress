import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { AdminLocaleProvider } from "@/lib/i18n/admin-locale";

const { session, redirect } = vi.hoisted(() => ({
  session: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("@/lib/auth/session.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session.server")>()),
  getSessionWithRole: session,
}));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/features/taxonomy/TaxonomyScreen", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/features/taxonomy/TaxonomyScreen")
  >()),
  default: () => <div>Taxonomy records</div>,
}));

import AdminTaxonomyRoute from "./page";

beforeEach(() => {
  vi.resetAllMocks();
  redirect.mockImplementation(() => {
    throw new Error("redirect");
  });
});

it("redirects missing sessions to sign-in with the taxonomy return URL", async () => {
  session.mockResolvedValue(null);
  await expect(AdminTaxonomyRoute()).rejects.toThrow("redirect");
  expect(redirect).toHaveBeenCalledWith(
    "/auth/sign-in?callbackUrl=%2Fadmin%2Ftaxonomy",
  );
});

it.each(["ADMIN", "EDITOR", "AUTHOR"])(
  "renders taxonomy for an authenticated %s",
  async (role) => {
    session.mockResolvedValue({ user: { id: "user-1", role } });
    render(await AdminTaxonomyRoute());
    expect(screen.getByText("Taxonomy records")).toBeInTheDocument();
    expect(redirect).not.toHaveBeenCalled();
  },
);

it.each(["SUBSCRIBER", null])(
  "shows denied access for role %s",
  async (role) => {
    session.mockResolvedValue({ user: { id: "user-1", role } });
    render(await AdminTaxonomyRoute());
    expect(screen.getByRole("alert")).toHaveTextContent(
      "You do not have permission",
    );
    expect(screen.queryByText("Taxonomy records")).not.toBeInTheDocument();
  },
);

it("shows the authorization feedback in Hungarian", async () => {
  session.mockResolvedValue({ user: { id: "user-1", role: "SUBSCRIBER" } });

  render(
    <AdminLocaleProvider locale="hu">
      {await AdminTaxonomyRoute()}
    </AdminLocaleProvider>,
  );

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Nincs jogosultsága a címkék kezeléséhez.",
  );
  expect(screen.queryByText("Taxonomy records")).not.toBeInTheDocument();
});
