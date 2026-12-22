import { fireEvent, screen } from "@testing-library/react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { useInteractionReady } from "./useInteractionReady";
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from "../primitives/Dropdown";

import type { ReactElement } from "react";

function ReadinessProbe() {
  return <span>{useInteractionReady() ? "ready" : "pending"}</span>;
}

function MenuFixture() {
  return (
    <Dropdown>
      <DropdownTrigger ariaLabel="Account">A</DropdownTrigger>
      <DropdownMenu aria-label="Account actions">
        <DropdownItem itemKey="profile">Profile</DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
}

function serverRender(element: ReactElement) {
  const container = document.createElement("div");
  container.innerHTML = renderToString(element);
  document.body.append(container);

  return container;
}

async function hydrate(
  container: HTMLElement,
  element: ReactElement,
  onRecoverableError: () => void,
) {
  await act(async () => {
    hydrateRoot(container, element, { onRecoverableError });
  });
}

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});

afterEach(() => {
  document.body.replaceChildren();
});

describe("useInteractionReady", () => {
  it("reports pending for server markup and ready once hydration attaches handlers", async () => {
    const container = serverRender(<ReadinessProbe />);
    const recoverableError = vi.fn();

    expect(container).toHaveTextContent("pending");

    await hydrate(container, <ReadinessProbe />, recoverableError);

    expect(container).toHaveTextContent("ready");
    expect(recoverableError).not.toHaveBeenCalled();
  });

  it("keeps a server-rendered menu trigger disabled until hydration makes it respond", async () => {
    const container = serverRender(<MenuFixture />);
    const recoverableError = vi.fn();

    expect(container.querySelector("button")).toBeDisabled();

    await hydrate(container, <MenuFixture />, recoverableError);

    const trigger = screen.getByRole("button", { name: "Account" });

    expect(trigger).toBeEnabled();
    fireEvent.click(trigger);
    expect(
      screen.getByRole("menu", { name: "Account actions" }),
    ).toBeInTheDocument();
    expect(recoverableError).not.toHaveBeenCalled();
  });
});
