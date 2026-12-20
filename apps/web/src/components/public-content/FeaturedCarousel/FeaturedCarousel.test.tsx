import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { FeaturedCarousel } from "./FeaturedCarousel";

const slides = ["First story", "Second story", "Third story"].map((text) => (
  <p key={text}>{text}</p>
));

it("shows one slide at a time and keeps inactive slides out of the accessibility tree", () => {
  render(<FeaturedCarousel slides={slides} />);

  const groups = screen
    .getAllByRole("group", { hidden: true })
    .filter((node) => node.getAttribute("aria-roledescription") === "slide");

  expect(groups).toHaveLength(3);
  expect(groups[0]).not.toHaveAttribute("inert");
  expect(groups[1]).toHaveAttribute("inert");
  expect(groups[1]).toHaveAttribute("aria-hidden", "true");
  expect(screen.getByText("1 / 3")).toBeInTheDocument();
});

it("moves with the controls, dots and arrow keys, wrapping at the ends", () => {
  render(<FeaturedCarousel slides={slides} />);
  const next = screen.getByRole("button", { name: "Next story" });
  const previous = screen.getByRole("button", { name: "Previous story" });

  fireEvent.click(next);
  expect(screen.getByText("2 / 3")).toBeInTheDocument();

  fireEvent.click(previous);
  fireEvent.click(previous);
  expect(screen.getByText("3 / 3")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Story 3" }));
  expect(screen.getByText("3 / 3")).toBeInTheDocument();

  fireEvent.keyDown(screen.getByRole("region", { name: "Top stories" }), {
    key: "ArrowRight",
  });
  expect(screen.getByText("1 / 3")).toBeInTheDocument();
});

it("renders nothing without slides", () => {
  const { container } = render(<FeaturedCarousel slides={[]} />);

  expect(container).toBeEmptyDOMElement();
});
