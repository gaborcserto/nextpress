import { HOMEPAGE_LIMITS } from "@nextpress/shared/homepage-settings";

import { useTranslations } from "@/lib/i18n/use-translations";
import { Input, Section } from "@/ui/primitives";

import { clamp } from "./homepage-composition";
import styles from "./HomepageCompositionFields.module.css";
import { HomepageModeField } from "./HomepageModeField";
import { HomepageSelector } from "../HomepageSelector/HomepageSelector";

import type { HomepageSectionProps } from "./homepage-section-props";

export function HomepageCarouselSection({
  value,
  sources,
  disabled,
  patch,
}: HomepageSectionProps) {
  const translate = useTranslations();
  const { carousel } = value;

  return (
    <Section
      title={translate("homepage.carousel.title")}
      desc={translate("homepage.carousel.description")}
    >
      <fieldset disabled={disabled} className="grid min-w-0 gap-4">
        <div className="flex flex-wrap items-start gap-4">
          <HomepageModeField
            value={carousel.mode}
            onChangeAction={(mode) =>
              patch({ carousel: { ...carousel, mode } })
            }
          />
          {carousel.mode === "automatic" ? (
            <CarouselSlidesField
              value={carousel.slides}
              onChangeAction={(slides) =>
                patch({ carousel: { ...carousel, slides } })
              }
            />
          ) : null}
        </div>
        {carousel.mode === "manual" ? (
          <div className={styles.expand}>
            <HomepageSelector
              label={translate("homepage.carousel.stories")}
              kind="content"
              ids={carousel.contentIds}
              selected={sources.storyLabels}
              max={HOMEPAGE_LIMITS.carouselPicks}
              search={sources.contentSearch}
              disabled={disabled}
              onChange={(contentIds) =>
                patch({ carousel: { ...carousel, contentIds } })
              }
            />
          </div>
        ) : null}
      </fieldset>
    </Section>
  );
}

function CarouselSlidesField({
  value,
  onChangeAction,
}: {
  value: number;
  onChangeAction: (slides: number) => void;
}) {
  const translate = useTranslations();

  return (
    <div className="w-36 max-w-full">
      <Input
        id="homepage-carousel-slides"
        label={translate("homepage.carousel.slides")}
        hint={translate("homepage.carousel.slidesHint", {
          min: HOMEPAGE_LIMITS.carouselSlides.min,
          max: HOMEPAGE_LIMITS.carouselSlides.max,
        })}
        type="number"
        fullWidth
        min={HOMEPAGE_LIMITS.carouselSlides.min}
        max={HOMEPAGE_LIMITS.carouselSlides.max}
        value={value}
        onChange={(event) =>
          onChangeAction(
            clamp(Number(event.target.value), HOMEPAGE_LIMITS.carouselSlides),
          )
        }
      />
    </div>
  );
}
