import { IoChevronBack, IoChevronForward } from "react-icons/io5";

import styles from "./FeaturedCarousel.module.css";

import type { CSSProperties, ReactNode } from "react";

import type { useMessages } from "@/lib/i18n/client";

type Text = ReturnType<typeof useMessages>;

// The arrow buttons, the slide dots, and the "n / total" status. Dots mirror the active slide.
export function CarouselControls({
  count,
  current,
  show,
  arrows,
  text,
}: {
  count: number;
  current: number;
  show: (index: number) => void;
  arrows: { previous: ReactNode; next: ReactNode };
  text: Text;
}) {
  return (
    <div className={styles.controls} data-carousel-controls>
      <button
        type="button"
        data-carousel-direction="previous"
        aria-label={text["carousel.previous"]}
        onClick={() => show(current - 1)}
      >
        {arrows.previous}
      </button>
      <CarouselDots count={count} current={current} show={show} text={text} />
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
  );
}

// One dot per slide; the dot for the current slide is pressed.
function CarouselDots({
  count,
  current,
  show,
  text,
}: {
  count: number;
  current: number;
  show: (index: number) => void;
  text: Text;
}) {
  return (
    <div
      className={styles.dots}
      style={{ "--active-slide": current } as CSSProperties}
      data-carousel-dots
      role="group"
      aria-label={text["carousel.label"]}
    >
      {Array.from({ length: count }, (_, index) => (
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
  );
}

export const defaultCarouselArrows = {
  previous: <IoChevronBack aria-hidden="true" focusable="false" />,
  next: <IoChevronForward aria-hidden="true" focusable="false" />,
};
