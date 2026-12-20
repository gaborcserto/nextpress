import { serviceUnavailableDigest } from "@nextpress/shared/service-unavailable";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import PublicError from "./error";
import GlobalError from "./global-error";

describe("Public error recovery", () => {
  it.each([
    ["en", "This page could not be loaded", "/en/posts", "/en/posts"],
    ["hu", "Az oldalt nem sikerült betölteni", "/hu/posts", "/hu/posts"],
    [
      "hu",
      "Az oldalt nem sikerült betölteni",
      "/hu/posts",
      "/live-preview?locale=hu",
    ],
  ])(
    "hydrates the global error for %s without a mismatch",
    async (locale, heading, href, location) => {
      window.history.replaceState(null, "", location);
      onTestFinished(() => window.history.replaceState(null, "", "/"));
      const frame = document.body.appendChild(document.createElement("iframe"));
      onTestFinished(() => frame.remove());
      const errorDocument = frame.contentDocument;

      if (!errorDocument) {
        throw new Error("Expected a document for the global error page");
      }

      const fallback = (
        <GlobalError error={new Error("private")} retry={vi.fn()} />
      );
      const markup = renderToStaticMarkup(fallback);
      errorDocument.open();
      errorDocument.write(`<!DOCTYPE html>${markup}`);
      errorDocument.close();
      expect(errorDocument.documentElement.lang).toBe("en");
      expect(errorDocument.body.textContent).toContain(
        "This page could not be loaded",
      );

      const recoverableErrors: unknown[] = [];
      let root: ReturnType<typeof hydrateRoot>;
      await act(async () => {
        root = hydrateRoot(errorDocument, fallback, {
          onRecoverableError: (error) => recoverableErrors.push(error),
        });
      });
      onTestFinished(() => act(() => root.unmount()));

      expect(recoverableErrors).toEqual([]);
      expect(errorDocument.documentElement.lang).toBe(locale);
      expect(errorDocument.querySelector("h1")?.textContent).toBe(heading);
      expect(errorDocument.querySelector(`a[href="${href}"]`)).not.toBeNull();
      expect(errorDocument.body.textContent).not.toContain("private");
    },
  );

  it("shows an outage using the production-safe error digest", () => {
    const error = Object.assign(new Error("redacted by Next.js"), {
      digest: serviceUnavailableDigest(),
    });
    render(<PublicError error={error} retry={vi.fn()} />);

    expect(screen.getByRole("main")).toHaveTextContent("503");
    expect(screen.getByRole("heading")).toHaveTextContent(
      "Service temporarily unavailable",
    );
    expect(screen.queryByText("redacted by Next.js")).not.toBeInTheDocument();
  });

  it("renders the same default skin attributes when the root layout fails", () => {
    const markup = renderToStaticMarkup(
      <GlobalError error={new Error("root failure")} retry={vi.fn()} />,
    );
    const html = new DOMParser().parseFromString(
      markup,
      "text/html",
    ).documentElement;
    expect(html.getAttribute("data-website-template")).toBe("minimal");
    expect(html.getAttribute("data-color-mode")).toBe("light");
    expect(html.hasAttribute("data-theme")).toBe(false);
  });

  it("keeps unexpected route failures generic and provides retry and navigation", () => {
    const retry = vi.fn();
    render(
      <PublicError
        error={new Error("secret database details")}
        retry={retry}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "This page could not be loaded" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("secret database details"),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/en/",
    );
    expect(screen.getByRole("link", { name: "Posts" })).toHaveAttribute(
      "href",
      "/en/posts",
    );
  });

  it("redacts root layout errors and lets visitors retry or navigate away", () => {
    const retry = vi.fn();
    // The root error renders its own <html> and needs a document with a window.
    const frame = document.body.appendChild(document.createElement("iframe"));
    onTestFinished(() => frame.remove());
    const errorDocument = frame.contentDocument;

    if (!errorDocument) {
      throw new Error("Expected a document for the global error page");
    }

    const page = render(
      <GlobalError error={new Error("private root failure")} retry={retry} />,
      { container: errorDocument, baseElement: errorDocument },
    );

    expect(
      page.getByRole("heading", { name: "This page could not be loaded" }),
    ).toBeInTheDocument();
    expect(page.queryByText("private root failure")).not.toBeInTheDocument();
    expect(page.getByRole("link", { name: "Posts" })).toHaveAttribute(
      "href",
      "/en/posts",
    );

    fireEvent.click(page.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledOnce();
  });

  it("uses the URL locale when the root layout fails", () => {
    window.history.replaceState(null, "", "/hu/posts");
    onTestFinished(() => window.history.replaceState(null, "", "/"));
    const frame = document.body.appendChild(document.createElement("iframe"));
    onTestFinished(() => frame.remove());
    const errorDocument = frame.contentDocument;

    if (!errorDocument) {
      throw new Error("Expected a document for the global error page");
    }

    const page = render(<GlobalError error={new Error()} retry={vi.fn()} />, {
      container: errorDocument,
      baseElement: errorDocument,
    });

    expect(errorDocument.documentElement).toHaveAttribute("lang", "hu");
    expect(
      page.getByRole("heading", { name: "Az oldalt nem sikerült betölteni" }),
    ).toBeVisible();
    expect(page.getByRole("link", { name: "Bejegyzések" })).toHaveAttribute(
      "href",
      "/hu/posts",
    );
  });
});
