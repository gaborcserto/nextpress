import { ContentMediaImage } from "../ContentMediaImage";

import type { PublicPostSummary } from "@/lib/content/public-content.server";

type PostCoverProps = {
  cover: PublicPostSummary["cover"];
  title: string;
  /** Card covers are smaller renditions; article covers request the larger variant. */
  card?: boolean;
  eager?: boolean;
  className?: string;
};

type CoverImage = NonNullable<PublicPostSummary["cover"]> & {
  width: number;
  height: number;
};

/** Unknown dimensions cannot reserve the source aspect ratio reliably. */
export function hasCoverImage(
  cover: PublicPostSummary["cover"],
): cover is CoverImage {
  return Boolean(
    cover &&
    cover.width &&
    cover.height &&
    cover.width >= 1 &&
    cover.height >= 1,
  );
}

export function PostCover({
  cover,
  title,
  card = false,
  eager = false,
  className,
}: PostCoverProps) {
  if (!cover || !hasCoverImage(cover)) {
    return null;
  }

  return (
    <div className={className}>
      <ContentMediaImage
        src={cover.url}
        variants={cover.variants}
        variantEdge={card ? 640 : 1280}
        viewer={!card && !cover.decorative}
        gif={cover.gif}
        alt={cover.decorative ? "" : cover.alt || `Cover for ${title}`}
        width={cover.width}
        height={cover.height}
        sizes={
          card
            ? "(max-width: 47.99rem) 100vw, (max-width: 72rem) 50vw, 720px"
            : "(max-width: 48rem) 100vw, 768px"
        }
        loading={eager || !card ? "eager" : "lazy"}
      />
    </div>
  );
}
