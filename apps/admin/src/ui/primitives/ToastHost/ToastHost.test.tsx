import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/ui/utils";

import { ToastHost } from "./ToastHost";

describe("ToastHost", () => {
  it("moves one updating upload toast between nested modal dialogs and the page", async () => {
    const outer = document.createElement("dialog");
    const inner = document.createElement("dialog");
    document.body.append(outer, inner);
    let active: HTMLDialogElement[] = [];
    const query = document.querySelectorAll.bind(document);
    const spy = vi
      .spyOn(document, "querySelectorAll")
      .mockImplementation((selector) =>
        selector === "dialog:modal"
          ? (active as unknown as NodeListOf<Element>)
          : query(selector),
      );
    render(<ToastHost />);
    let update: ReturnType<typeof showToast>;
    act(() => {
      update = showToast("Uploading files", "loading");
    });
    act(() => {
      active = [outer];
      outer.setAttribute("open", "");
    });
    await waitFor(() =>
      expect(outer).toContainElement(screen.getByText("Uploading files")),
    );
    act(() => {
      active = [outer, inner];
      inner.setAttribute("open", "");
    });
    await waitFor(() =>
      expect(inner).toContainElement(screen.getByText("Uploading files")),
    );
    act(() => update("Upload complete", "success"));
    expect(inner).toContainElement(screen.getByText("Upload complete"));
    act(() => {
      active = [outer];
      inner.removeAttribute("open");
    });
    await waitFor(() =>
      expect(outer).toContainElement(screen.getByText("Upload complete")),
    );
    act(() => {
      active = [];
      outer.removeAttribute("open");
    });
    await waitFor(() =>
      expect(document.body).toContainElement(
        screen.getByText("Upload complete"),
      ),
    );
    expect(screen.getAllByText("Upload complete")).toHaveLength(1);
    spy.mockRestore();
    outer.remove();
    inner.remove();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("announces a neutral success toast and dismisses it after four seconds", () => {
    vi.useFakeTimers();
    render(<ToastHost />);

    act(() =>
      showToast("Saved", "success", { desc: "Your changes are ready." }),
    );

    expect(screen.getByRole("status")).toHaveTextContent("Saved");
    expect(
      screen.getByText("Saved").closest("[data-stack-mode]"),
    ).toHaveAttribute("data-placement", "top-center");
    expect(screen.getByText("Your changes are ready.")).toBeVisible();

    act(() => vi.advanceTimersByTime(4000));
    expect(screen.getByRole("status").parentElement).toHaveStyle({
      opacity: "0",
    });
  });

  it("keeps loading notifications until dismissed and suppresses duplicate active messages", () => {
    render(<ToastHost />);

    act(() => {
      showToast("Uploading", "loading");
      showToast("Uploading", "loading");
    });

    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Dismiss notification" }),
    ).toBeVisible();
  });

  it("announces errors assertively", () => {
    render(<ToastHost />);

    act(() => showToast("Could not save", "error"));

    expect(screen.getByRole("alert")).toHaveAttribute("aria-live", "assertive");
  });

  it("preserves the existing no-argument dismissal handle", () => {
    render(<ToastHost />);
    let dismiss: ReturnType<typeof showToast>;
    act(() => {
      dismiss = showToast("Dismiss me", "loading");
    });

    act(() => dismiss());
    expect(screen.getByRole("status").parentElement).toHaveStyle({
      opacity: "0",
    });
  });

  it("replaces the timer when a toast is updated, including persistent progress", () => {
    vi.useFakeTimers();
    render(<ToastHost />);

    let update: ReturnType<typeof showToast>;
    act(() => {
      update = showToast("Starting", "info", { duration: 1000 });
    });
    act(() => vi.advanceTimersByTime(500));
    act(() => update("Uploading", "loading"));
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole("status")).toHaveTextContent("Uploading");
    expect(screen.getByRole("status").parentElement).not.toHaveStyle({
      opacity: "0",
    });

    act(() => update("Complete", "success", { duration: 1000 }));
    expect(screen.getAllByRole("status")).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole("status").parentElement).toHaveStyle({
      opacity: "0",
    });
  });

  it.each(["success", "error", "warning", "info", "attention"] as const)(
    "renders the decorative %s status icon",
    (type) => {
      render(<ToastHost />);

      act(() => showToast(`${type} notice`, type));

      const icon = screen
        .getByText(`${type} notice`)
        .closest("[role='status'], [role='alert']")
        ?.querySelector("[aria-hidden='true']");
      expect(icon).toHaveAttribute("aria-hidden", "true");
      expect(icon?.querySelector("svg")).toBeInTheDocument();
    },
  );

  it("uses configured placement and expands the collapsed stack on interaction", () => {
    render(
      <ToastHost placement="top-center" maxVisible={3} stackMode="collapsed" />,
    );

    act(() => {
      showToast("First", "info");
      showToast("Second", "info");
    });

    const viewport = screen.getByText("Second").closest("[data-stack-mode]");
    expect(viewport).toHaveAttribute("data-placement", "top-center");
    expect(viewport).toHaveAttribute("data-expanded", "false");
    expect(screen.getAllByRole("status")).toHaveLength(2);

    if (!viewport) {
      throw new Error("Expected the configured toast viewport to render.");
    }

    act(() => fireEvent.pointerEnter(viewport));
    expect(viewport).toHaveAttribute("data-expanded", "true");
  });
});
