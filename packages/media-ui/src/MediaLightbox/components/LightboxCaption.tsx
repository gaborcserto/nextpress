import styles from "../MediaLightbox.module.css";

import type { MediaLightboxImage } from "../MediaLightbox.types";

export function LightboxCaption({
  image,
  captionId,
}: {
  image: MediaLightboxImage | undefined;
  captionId: string;
}) {
  if (!image?.title && !image?.dimensions && !image?.caption) {
    return null;
  }

  return (
    <figcaption className={styles.caption}>
      {image.title && <p className={styles.title}>{image.title}</p>}
      {image.dimensions && (
        <p className={styles.dimensions}>{image.dimensions}</p>
      )}
      {image.caption && <p id={captionId}>{image.caption}</p>}
    </figcaption>
  );
}
