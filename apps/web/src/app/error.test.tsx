import { serviceUnavailableDigest } from "@nextpress/shared/service-unavailable";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { WebsiteTemplateProvider } from "@/lib/website-template-context";

import PublicError from "./error";
import GlobalError from "./global-error";

describe("Public error recovery", () => {
  it.each([
    ["/", "/"],
    ["/hu/posts", "/"],
    ["/live-preview?locale=hu", "/"],
  ])(
    "hydrates the self-contained global error at %s without a mismatch",
    async (location, href) => {
      window.history.replaceState(null, "", location);
      onTestFinished(() => window.history.replaceState(null, "", "/"));
      const frame = document.body.appendChild(document.createElement("iframe"));
      onTestFinished(() => frame.remove());
      const errorDocument = frame.contentDocument;

      if (!errorDocument) {
        throw new Error("Expected a document for the global error page");
      }

      const fallback = (
        <GlobalError error={new Error("private")} reset={vi.fn()} />
      );
      const markup = renderToStaticMarkup(fallback);
      errorDocument.open();
      errorDocument.write(`<!DOCTYPE html>${markup}`);
      errorDocument.close();
      expect(errorDocument.documentElement.lang).toBe("en");
      expect(errorDocument.body.textContent).toContain("Something went wrong");

      const recoverableErrors: unknown[] = [];
      let root: ReturnType<typeof hydrateRoot>;
      await act(async () => {
        root = hydrateRoot(errorDocument, fallback, {
          onRecoverableError: (error) => recoverableErrors.push(error),
        });
      });
      onTestFinished(() => act(() => root.unmount()));

      expect(recoverableErrors).toEqual([]);
      expect(errorDocument.documentElement.lang).toBe("en");
      expect(errorDocument.querySelector("h1")?.textContent).toBe(
        "Something went wrong",
      );
      expect(errorDocument.querySelector(`a[href="${href}"]`)).not.toBeNull();
      expect(errorDocument.body.textContent).not.toContain("private");
    },
  );

  it("shows the 500 design with the production-safe digest as the reference when the API is unavailable", () => {
    const digest = serviceUnavailableDigest();
    const error = Object.assign(new Error("redacted by Next.js"), { digest });
    render(<PublicError error={error} reset={vi.fn()} />);

    expect(screen.getByRole("main")).toHaveTextContent("500");
    expect(screen.getByRole("heading")).toHaveTextContent(
      "Something went wrong on my end.",
    );
    expect(screen.getByText(digest)).toBeInTheDocument();
    expect(screen.queryByText("redacted by Next.js")).not.toBeInTheDocument();
  });

  it("renders the global error without providers, scripts or app stylesheets, and keeps it out of search", () => {
    const markup = renderToStaticMarkup(
      <GlobalError error={new Error("root failure")} reset={vi.fn()} />,
    );
    const html = new DOMParser().parseFromString(
      markup,
      "text/html",
    ).documentElement;

    expect(
      html.querySelector("meta[name='robots']")?.getAttribute("content"),
    ).toBe("noindex");
    expect(html.querySelector("style")).toBeNull();
    expect(html.querySelector("link")).toBeNull();
    expect(html.querySelector("script")).toBeNull();
    expect(html.getAttribute("data-website-template")).toBeNull();
    expect(html.hasAttribute("data-theme")).toBe(false);
  });

  it.each([
    ["dark", "dark"],
    ["light", "light"],
  ])(
    "applies a saved %s colour choice to the document before the page is shown",
    (saved, applied) => {
      document.cookie = `np-color-mode=${saved}; path=/`;
      onTestFinished(() => {
        document.cookie = "np-color-mode=; path=/; max-age=0";
        delete document.documentElement.dataset.theme;
      });

      render(<GlobalError error={new Error()} reset={vi.fn()} />);

      expect(document.documentElement.dataset.theme).toBe(applied);
    },
  );

  it("leaves the system colour scheme in charge when no choice is saved", () => {
    document.cookie = "np-color-mode=; path=/; max-age=0";
    onTestFinished(() => {
      delete document.documentElement.dataset.theme;
    });
    document.documentElement.dataset.theme = "dark";

    render(<GlobalError error={new Error()} reset={vi.fn()} />);

    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("keeps unexpected route failures generic and provides retry and front-page navigation", () => {
    const reset = vi.fn();
    render(
      <PublicError
        error={new Error("secret database details")}
        reset={reset}
      />,
    );

    expect(
      screen.getByRole("heading", {
        name: "Something went wrong on my end.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("secret database details"),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("link", { name: "Back to the front page" }),
    ).toHaveAttribute("href", "/en/");
  });

  it("renders the Magazine 500 for Magazine sites and copies the digest reference", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    onTestFinished(() => {
      Reflect.deleteProperty(navigator, "clipboard");
    });
    const error = Object.assign(new Error("redacted"), {
      digest: "1234567890",
    });
    render(
      <WebsiteTemplateProvider template="magazine">
        <PublicError error={error} reset={vi.fn()} />
      </WebsiteTemplateProvider>,
    );

    expect(
      screen.getByRole("heading", { name: "Something went wrong on our side" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Front page" })).toHaveAttribute(
      "href",
      "/en/",
    );
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    expect(writeText).toHaveBeenCalledWith("1234567890");
    expect(
      await screen.findByRole("button", { name: "Copied" }),
    ).toBeInTheDocument();
  });

  it("omits the reference line and copy control when Next.js provides no digest", () => {
    render(<PublicError error={new Error("no digest")} reset={vi.fn()} />);

    expect(
      screen.queryByRole("button", { name: "Copy" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Reference/)).not.toBeInTheDocument();
  });

  it("redacts root layout errors and lets visitors retry or navigate away", () => {
    const reset = vi.fn();
    // The root error renders its own <html> and needs a document with a window.
    const frame = document.body.appendChild(document.createElement("iframe"));
    onTestFinished(() => frame.remove());
    const errorDocument = frame.contentDocument;

    if (!errorDocument) {
      throw new Error("Expected a document for the global error page");
    }

    const page = render(
      <GlobalError error={new Error("private root failure")} reset={reset} />,
      { container: errorDocument, baseElement: errorDocument },
    );

    expect(
      page.getByRole("heading", { name: "Something went wrong" }),
    ).toBeInTheDocument();
    expect(page.queryByText("private root failure")).not.toBeInTheDocument();
    expect(
      page.getByRole("link", { name: "Go to the front page" }),
    ).toHaveAttribute("href", "/");

    fireEvent.click(page.getByRole("button", { name: "Try again" }));

    expect(reset).toHaveBeenCalledOnce();
  });

  it("keeps the root-failure page in English on Hungarian URLs because no catalogue is available", () => {
    window.history.replaceState(null, "", "/hu/posts");
    onTestFinished(() => window.history.replaceState(null, "", "/"));
    const frame = document.body.appendChild(document.createElement("iframe"));
    onTestFinished(() => frame.remove());
    const errorDocument = frame.contentDocument;

    if (!errorDocument) {
      throw new Error("Expected a document for the global error page");
    }

    const page = render(<GlobalError error={new Error()} reset={vi.fn()} />, {
      container: errorDocument,
      baseElement: errorDocument,
    });

    expect(errorDocument.documentElement).toHaveAttribute("lang", "en");
    expect(
      page.getByRole("heading", { name: "Something went wrong" }),
    ).toBeVisible();
    expect(
      page.getByRole("link", { name: "Go to the front page" }),
    ).toHaveAttribute("href", "/");
  });
});
