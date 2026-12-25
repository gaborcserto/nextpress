import { serializeRichContent } from "@nextpress/shared/content";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { RichContent } from "./RichContent";

const youtube = {
  type: "embed",
  provider: "youtube",
  kind: "video",
  url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  contentId: "dQw4w9WgXcQ",
  children: [{ text: "" }],
} as const;

const instagram = {
  type: "embed",
  provider: "instagram",
  kind: "post",
  url: "https://www.instagram.com/p/CxYz_12ab/",
  contentId: "p/CxYz_12ab",
  children: [{ text: "" }],
} as const;

describe("EmbedBlock", () => {
  it("renders no third-party frame until the reader asks for it", () => {
    const { container } = render(
      <RichContent content={serializeRichContent([youtube])} />,
    );

    expect(container.querySelector("iframe")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Load YouTube content" }),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Open on YouTube" }),
    ).toHaveAttribute("href", "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });

  it("server markup contains no provider frame and no provider request target", () => {
    const markup = renderToStaticMarkup(
      <RichContent content={serializeRichContent([youtube])} />,
    );

    expect(markup).not.toContain("<iframe");
    expect(markup).not.toContain("youtube-nocookie");
  });

  it("loads a sandboxed, privacy-enhanced frame from the validated identifier after a click", () => {
    render(<RichContent content={serializeRichContent([youtube])} />);

    fireEvent.click(
      screen.getByRole("button", { name: "Load YouTube content" }),
    );

    const frame = screen.getByTitle("YouTube: Video");
    expect(frame.tagName).toBe("IFRAME");
    expect(frame).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0",
    );
    expect(frame).toHaveAttribute(
      "referrerpolicy",
      "strict-origin-when-cross-origin",
    );
    expect(frame.getAttribute("sandbox")).toContain(
      "allow-popups-to-escape-sandbox",
    );
    expect(frame.getAttribute("sandbox")).not.toContain("allow-top-navigation");
    expect(frame.getAttribute("src")).not.toContain("autoplay");
    expect(screen.getByRole("status")).toHaveTextContent(
      "YouTube content loaded.",
    );
  });

  it("shows a link to the original content, and no frame, for providers without a safe embed", () => {
    const { container } = render(
      <RichContent content={serializeRichContent([instagram])} />,
    );

    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.queryByRole("button", { name: /Load Instagram/ })).toBeNull();
    const link = screen.getByRole("link", { name: "Open on Instagram" });
    expect(link).toHaveAttribute(
      "href",
      "https://www.instagram.com/p/CxYz_12ab/",
    );
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("keeps several embeds on one page independent of each other", () => {
    const { container } = render(
      <RichContent
        content={serializeRichContent([
          youtube,
          {
            ...youtube,
            url: "https://www.youtube.com/watch?v=aaaaaaaaaaa",
            contentId: "aaaaaaaaaaa",
          },
          {
            ...youtube,
            url: "https://vimeo.com/76979871",
            provider: "vimeo",
            contentId: "76979871",
          },
        ])}
      />,
    );

    const loadButtons = screen.getAllByRole("button", { name: /Load/ });
    expect(loadButtons).toHaveLength(3);

    fireEvent.click(loadButtons[1] as HTMLElement);

    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    expect(container.querySelector("iframe")).toHaveAttribute(
      "src",
      expect.stringContaining("aaaaaaaaaaa"),
    );
    expect(screen.getAllByRole("button", { name: /Load/ })).toHaveLength(2);
  });

  it("does not render stored embeds that fail canonical validation", () => {
    const { container } = render(
      <RichContent
        content={JSON.stringify({
          version: 1,
          blocks: [{ ...youtube, url: "https://evil.example/embed/x" }],
        })}
      />,
    );

    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.queryByRole("button", { name: /Load/ })).toBeNull();
  });

  it("keeps the load control and its notice inside the embed container for narrow layouts", () => {
    render(
      <RichContent
        content={serializeRichContent([
          {
            type: "embed",
            provider: "spotify",
            kind: "track",
            url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
            contentId: "4uLU6hMCjMI75M1A2tKUQC",
            children: [{ text: "" }],
          },
        ])}
      />,
    );

    const button = screen.getByRole("button", { name: "Load Spotify content" });
    const wrapper = button.closest("[data-provider]");

    expect(wrapper).toHaveAttribute("data-provider", "spotify");
    expect(
      within(wrapper as HTMLElement).getByRole("link", {
        name: "Open on Spotify",
      }),
    ).toBeVisible();
  });
});
