import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import {
  GenericNotFoundPage,
  GenericServerErrorPage,
} from "./GenericErrorPage";

const copy = {
  label: "Server error",
  title: "Something went wrong",
  text: "An unexpected error happened on the server.",
  retry: "Try again",
  frontPage: "Go to the front page",
  reference: "Reference",
  copy: "Copy",
  copied: "Copied",
  footer: "Powered by",
};

describe("Generic error pages", () => {
  it("renders the generic 404 with the status, message and a front-page link and no search or header", () => {
    render(
      <GenericNotFoundPage
        homeHref="/en/"
        copy={{
          label: "Not found",
          title: "Page not found",
          text: "The page you’re looking for doesn’t exist.",
          frontPage: "Go to the front page",
          footer: "Powered by",
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
    expect(screen.getByText("404")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to the front page" }),
    ).toHaveAttribute("href", "/en/");
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
  });

  it("omits the text mark above the panel and ends the footer with the shared wordmark after the credit", () => {
    const { container } = render(
      <GenericNotFoundPage
        homeHref="/en/"
        copy={{
          label: "Not found",
          title: "Page not found",
          text: "The page you’re looking for doesn’t exist.",
          frontPage: "Go to the front page",
          footer: "Powered by",
        }}
      />,
    );
    const panel = container.querySelector("section");
    const footer = container.querySelector("section + p");

    expect(panel?.parentElement?.firstElementChild).toBe(panel);
    expect(footer).toHaveTextContent("Powered by");
    expect(footer?.querySelector(".nextpress-wordmark")).toHaveTextContent(
      "nextpress",
    );
    expect(footer?.lastElementChild).toHaveClass("nextpress-wordmark");
  });

  it("brands the 500 footer with the same wordmark", () => {
    const { container } = render(
      <GenericServerErrorPage copy={copy} homeHref="/" onRetry={vi.fn()} />,
    );

    expect(
      container.querySelector("section + p .nextpress-wordmark"),
    ).toBeInTheDocument();
    expect(
      container.querySelector("section")?.parentElement?.firstElementChild,
    ).toBe(container.querySelector("section"));
  });

  it("retries through the reset callback and shows the digest as the reference", () => {
    const onRetry = vi.fn();
    render(
      <GenericServerErrorPage
        copy={copy}
        homeHref="/"
        digest="1234567890"
        onRetry={onRetry}
      />,
    );

    expect(screen.getByText("500")).toBeInTheDocument();
    expect(screen.getByText("1234567890")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("copies the reference digest and then confirms the copy", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    onTestFinished(() => {
      Reflect.deleteProperty(navigator, "clipboard");
    });
    render(
      <GenericServerErrorPage
        copy={copy}
        homeHref="/"
        digest="1234567890"
        onRetry={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    expect(writeText).toHaveBeenCalledWith("1234567890");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Copied" }),
      ).toBeInTheDocument(),
    );
  });

  it("omits the reference line when Next.js provides no digest", () => {
    render(
      <GenericServerErrorPage copy={copy} homeHref="/" onRetry={vi.fn()} />,
    );

    expect(screen.queryByText("Reference")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copy" }),
    ).not.toBeInTheDocument();
  });
});
