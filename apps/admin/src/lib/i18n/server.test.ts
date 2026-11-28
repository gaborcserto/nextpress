import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "hu" }) }),
  headers: async () => new Headers({ "accept-language": "en" }),
}));

import {
  getAdminLocale,
  getNamespaceTranslations,
  getTranslations,
} from "./server";

describe("Admin server translations", () => {
  it("uses the request locale for full and scoped translations", async () => {
    expect(await getAdminLocale()).toBe("hu");
    expect((await getTranslations())("general.actions.save")).toBe("Mentés");
    expect((await getNamespaceTranslations("general"))("actions.save")).toBe(
      "Mentés",
    );
  });
});
