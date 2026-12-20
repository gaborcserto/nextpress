import { fireEvent, render, screen } from "@testing-library/react";
import Link from "next/link";
import { beforeEach, expect, it, vi } from "vitest";

const { pathname } = vi.hoisted(() => ({ pathname: { current: "/" } }));

vi.mock("next/navigation", () => ({
  usePathname: () => pathname.current,
}));

import { SiteNavigation } from "./SiteNavigation";

beforeEach(() => {
  pathname.current = "/";
  document.body.innerHTML = "";
});

function renderNavigation() {
  return render(
    <>
      <main id="main-content">Page</main>
      <footer>Footer</footer>
      <SiteNavigation>
        <ul>
          <li>
            <Link href="/about">About</Link>
          </li>
        </ul>
      </SiteNavigation>
    </>,
  );
}

it("opens the navigation, makes the page inert, and closes on Escape", () => {
  renderNavigation();
  const toggle = screen.getByRole("button", { name: "Open navigation" });
  const panel = screen.getByRole("navigation", { name: "Primary" });

  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(panel).toHaveAttribute("data-open", "false");

  fireEvent.click(toggle);

  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(panel).toHaveAttribute("data-open", "true");
  expect(document.getElementById("main-content")).toHaveProperty("inert", true);

  fireEvent.keyDown(document, { key: "Escape" });

  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(toggle).toHaveFocus();
  expect(document.getElementById("main-content")).toHaveProperty(
    "inert",
    false,
  );
});

it("closes when the route changes", () => {
  const { rerender } = renderNavigation();
  fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));

  pathname.current = "/about";
  rerender(
    <>
      <main id="main-content">Page</main>
      <footer>Footer</footer>
      <SiteNavigation>
        <ul>
          <li>
            <Link href="/about">About</Link>
          </li>
        </ul>
      </SiteNavigation>
    </>,
  );

  expect(screen.getByRole("navigation", { name: "Primary" })).toHaveAttribute(
    "data-open",
    "false",
  );
});
