import { fireEvent, render, screen, within } from "@testing-library/react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ThemePreferenceProvider } from "./ThemePreferenceContext";
import ThemeToggle from "./ThemeToggle";

afterEach(() => {
  document.documentElement.removeAttribute("data-theme");
  document.cookie = "theme=; path=/; max-age=0";
});

describe("Theme preference", () => {
  it("opens on ArrowDown and marks the saved preference", () => {
    document.documentElement.setAttribute("data-theme", "dark");
    render(<ThemeToggle />);
    const trigger = screen.getByRole("button", { name: "Theme: Dark" });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const menu = screen.getByRole("menu", { name: "Theme" });

    expect(
      within(menu).getByRole("menuitemradio", { name: "Dark", checked: true }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitemradio", { name: "Light" }),
    ).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(
      within(menu).getByRole("menuitemradio", { name: "Dark" }),
    ).toHaveFocus();
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(menu).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("persists an explicit choice and restores system mode by removing the override", async () => {
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("button", { name: "Theme: System" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Light" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(document.cookie).toContain("theme=light");

    const trigger = await screen.findByRole("button", { name: "Theme: Light" });
    expect(trigger).toHaveFocus();
    fireEvent.click(trigger);
    expect(
      screen.getByRole("menuitemradio", { name: "Light", checked: true }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitemradio", { name: "System" }));
    expect(document.documentElement).not.toHaveAttribute("data-theme");
    expect(document.cookie).not.toContain("theme=");
    expect(
      await screen.findByRole("button", { name: "Theme: System" }),
    ).toHaveFocus();
  });
});

describe("Theme control server render", () => {
  beforeAll(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  });

  it("shows the stored preference in server markup and keeps it through hydration", async () => {
    const recoverableError = vi.fn();
    const element = (
      <ThemePreferenceProvider initialPreference="dark">
        <ThemeToggle />
      </ThemePreferenceProvider>
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(element);
    document.body.append(container);

    expect(container.querySelector("button")).toHaveAttribute(
      "aria-label",
      "Theme: Dark",
    );

    document.documentElement.setAttribute("data-theme", "dark");
    await act(async () => {
      hydrateRoot(container, element, { onRecoverableError: recoverableError });
    });

    expect(screen.getByRole("button", { name: "Theme: Dark" })).toBeEnabled();
    expect(recoverableError).not.toHaveBeenCalled();
    container.remove();
  });

  it("falls back to system when no preference cookie is present", () => {
    const markup = renderToString(<ThemeToggle />);

    expect(markup).toContain("Theme: System");
  });
});
