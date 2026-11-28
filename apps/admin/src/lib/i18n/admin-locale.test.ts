import { renderHook } from "@testing-library/react";
import { act, createElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AdminLocaleProvider, useLanguage } from "./admin-locale";
import { useFormatter, useTranslations } from "./use-translations";

describe("Admin locale selection", () => {
  it("persists an explicit selection matching the browser-derived initial locale", () => {
    document.cookie = "admin-locale=; Path=/; Max-Age=0";
    const { result } = renderHook(() => useLanguage(), {
      wrapper: ({ children }) =>
        createElement(AdminLocaleProvider, { locale: "hu" }, children),
    });

    act(() => result.current.setLocale("hu"));

    expect(document.cookie).toContain("admin-locale=hu");
  });

  it("defaults to English and persists locale changes for the Admin app", () => {
    document.cookie = "admin-locale=en; Path=/; Max-Age=0";
    const { result } = renderHook(() => useLanguage(), {
      wrapper: ({ children }) =>
        createElement(AdminLocaleProvider, { locale: "en" }, children),
    });

    expect(result.current.locale).toBe("en");

    act(() => result.current.setLocale("hu"));

    expect(result.current.locale).toBe("hu");
    expect(document.cookie).toContain("admin-locale=hu");
    expect(document.documentElement).toHaveAttribute("lang", "hu");
  });

  it("updates scoped translations and formatting when the language changes", () => {
    const { result } = renderHook(
      () => ({
        language: useLanguage(),
        t: useTranslations("general"),
        formatter: useFormatter(),
      }),
      {
        wrapper: ({ children }) =>
          createElement(AdminLocaleProvider, { locale: "en" }, children),
      },
    );

    expect(result.current.t("actions.save")).toBe("Save");
    expect(result.current.formatter.number(1234.5)).toBe("1,234.5");
    act(() => result.current.language.setLocale("hu"));
    expect(result.current.t("actions.save")).toBe("Mentés");
    expect(result.current.formatter.number(1234.5)).toContain(",5");
  });

  it("requires an explicit provider outside the test environment", () => {
    vi.stubEnv("NODE_ENV", "production");

    try {
      expect(() => renderHook(() => useLanguage())).toThrow(
        "AdminLocaleProvider is required",
      );
      const { result } = renderHook(() => useLanguage(), {
        wrapper: ({ children }) =>
          createElement(AdminLocaleProvider, { locale: "hu" }, children),
      });
      expect(result.current.locale).toBe("hu");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("hydrates the server locale even when the browser cookie differs", async () => {
    document.cookie = "admin-locale=en; Path=/";

    function Label() {
      const t = useTranslations("general");

      return createElement("span", null, t("actions.save"));
    }

    const tree = createElement(
      AdminLocaleProvider,
      { locale: "hu" },
      createElement(Label),
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(tree);
    document.body.append(container);
    const recoverableError = vi.fn();
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, tree, {
        onRecoverableError: recoverableError,
      });
    });
    expect(container.textContent).toBe("Mentés");
    expect(recoverableError).not.toHaveBeenCalled();
    await act(async () => root.unmount());
    container.remove();
  });
});
