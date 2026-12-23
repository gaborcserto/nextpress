import styles from "./FeaturedCarousel.module.css";

import type { ReactNode } from "react";

import type { useMessages } from "@/lib/i18n/client";

// The slides in a track that moves to the current one; inactive slides are hidden from assistive technology.
export function CarouselTrack({
  slides,
  current,
  text,
}: {
  slides: ReactNode[];
  current: number;
  text: ReturnType<typeof useMessages>;
}) {
  return (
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
  );
}
