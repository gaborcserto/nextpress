"use client";

import { useState } from "react";
import { IoChevronBack, IoChevronForward } from "react-icons/io5";

import { useMessages } from "@/lib/i18n/client";

import styles from "./FeaturedCarousel.module.css";

import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

/**
 * Shared carousel mechanics. Templates own the presentation: the wrapper receives a class,
 * and the markup exposes data attributes that the template stylesheet targets.
 */
export function FeaturedCarousel({
  slides,
  className,
  arrows = {
    previous: <IoChevronBack aria-hidden="true" focusable="false" />,
    next: <IoChevronForward aria-hidden="true" focusable="false" />,
  },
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
      <div className={styles.viewport} data-carousel-viewport>
        <div
          className={styles.track}
          data-carousel-track
          style={{ transform: `translateX(${-current * 100}%)` }}
        >
          {slides.map((slide, index) => (
            <div
              key={index}
              role="group"
              aria-roledescription="slide"
              aria-label={text["carousel.slide"].replace(
                "{number}",
                String(index + 1),
              )}
              aria-hidden={index !== current}
              inert={index !== current}
              className={styles.slide}
              data-carousel-slide
            >
              {slide}
            </div>
          ))}
        </div>
      </div>
      <div className={styles.controls} data-carousel-controls>
        <button
          type="button"
          data-carousel-direction="previous"
          aria-label={text["carousel.previous"]}
          onClick={() => show(current - 1)}
        >
          {arrows.previous}
        </button>
        <div
          className={styles.dots}
          style={{ "--active-slide": current } as CSSProperties}
          data-carousel-dots
          role="group"
          aria-label={text["carousel.label"]}
        >
          {slides.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={text["carousel.slide"].replace(
                "{number}",
                String(index + 1),
              )}
              aria-pressed={index === current}
              data-carousel-dot
              onClick={() => show(index)}
            />
          ))}
        </div>
        <p data-carousel-status aria-live="polite">
          {current + 1} / {count}
        </p>
        <button
          type="button"
          data-carousel-direction="next"
          aria-label={text["carousel.next"]}
          onClick={() => show(current + 1)}
        >
          {arrows.next}
        </button>
      </div>
    </section>
  );
}
