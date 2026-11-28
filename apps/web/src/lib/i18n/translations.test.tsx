import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-nextpress-locale": "hu" }),
}));

import { LocaleProvider, useTranslations } from "./client";
import { createTranslations } from "./messages";
import { getNamespaceTranslations, getTranslations } from "./server";

function Label() {
  const t = useTranslations("navigation");

  return <span>{t("home")}</span>;
}

describe("Web translation access", () => {
  it("supports typed scoped lookup and interpolation", () => {
    expect(createTranslations("en", "navigation")("home")).toBe("Home");
    expect(
      createTranslations("en", "posts")("loadedOne", { count: 1, page: 2 }),
    ).toBe("Loaded 1 more post. Page 2.");
  });

  it("uses the provided locale in client components", () => {
    render(
      <LocaleProvider locale="hu">
        <Label />
      </LocaleProvider>,
    );
    expect(
      screen.getByText(createTranslations("hu", "navigation")("home")),
    ).toBeVisible();
  });

  it("uses the trusted request locale for server translations", async () => {
    expect((await getTranslations())("navigation.home")).toBe(
      createTranslations("hu")("navigation.home"),
    );
    expect((await getNamespaceTranslations("navigation"))("home")).toBe(
      createTranslations("hu", "navigation")("home"),
    );
  });
});
