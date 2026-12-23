"use client";

import { useState } from "react";

import { useMessages } from "@/lib/i18n/client";

import { CarouselControls, defaultCarouselArrows } from "./CarouselControls";
import { CarouselTrack } from "./CarouselTrack";

import type { KeyboardEvent, ReactNode } from "react";

/**
 * Shared carousel mechanics. Templates own the presentation: the wrapper receives a class,
 * and the markup exposes data attributes that the template stylesheet targets.
 */
export function FeaturedCarousel({
  slides,
  className,
  arrows = defaultCarouselArrows,
}: {
  slides: ReactNode[];
  className?: string;
  /** Template-specific arrow glyphs; the default chevrons are shared by templates that do not set them. */
  arrows?: { previous: ReactNode; next: ReactNode };
}) {
  const text = useMessages();
  const [current, setCurrent] = useState(0);
  const count = slides.length;

  if (count === 0) {
    return null;
  }

  function show(index: number) {
    setCurrent(((index % count) + count) % count);
  }

  // The arrow keys move between slides from anywhere inside the carousel.
  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      show(current + (event.key === "ArrowRight" ? 1 : -1));
    }
  }

  return (
    <section
      className={className}
      aria-roledescription="carousel"
      aria-label={text["carousel.label"]}
      onKeyDown={handleKey}
      data-carousel
    >
      <CarouselTrack slides={slides} current={current} text={text} />
      <CarouselControls
        count={count}
        current={current}
        show={show}
        arrows={arrows}
        text={text}
      />
    </section>
  );
}
