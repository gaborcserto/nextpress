"use client";

import { createContext, type ReactNode } from "react";

import type { ImageVariant } from "@nextpress/shared/media";

// Media already known to the page (dimensions and variants), so images render without refetching.
export type ContentMediaItem = {
  id: string;
  width: number | null;
  height: number | null;
  variants: readonly ImageVariant[];
};

const ContentMediaContext = createContext<readonly ContentMediaItem[]>([]);

export function ContentMediaProvider({
  media,
  children,
}: {
  media?: readonly ContentMediaItem[];
  children: ReactNode;
}) {
  return (
    <ContentMediaContext.Provider value={media ?? []}>
      {children}
    </ContentMediaContext.Provider>
  );
}

export { ContentMediaContext };
