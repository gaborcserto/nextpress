import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("./globals.css", () => ({}));

import { ToastHost } from "@/ui/primitives/ToastHost";

import RootLayout from "./layout";

it("renders the real toast host within the root locale provider in production", async () => {
  const layout = await RootLayout({ children: <p>Admin content</p> });
  vi.stubEnv("NODE_ENV", "production");
  vi.stubGlobal("document", undefined);

  try {
    expect(() => renderToStaticMarkup(<ToastHost />)).toThrow(
      "AdminLocaleProvider is required",
    );
    expect(renderToStaticMarkup(layout)).toContain("Admin content");
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
