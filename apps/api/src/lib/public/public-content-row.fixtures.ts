import { serializeRichContent } from "@nextpress/shared/content";

/** A published post row as Prisma returns it, with private fields the public projection must drop. */
export const row = {
  slug: "published",
  title: "Published",
  excerpt: "Legacy summary",
  readingMinutes: 1,
  content: serializeRichContent([
    { type: "paragraph", children: [{ text: "Body", bold: true }] },
  ]),
  publishedAt: new Date("2024-01-01T00:00:00Z"),
  author: {
    name: "Author",
    email: "private@example.test",
    role: "ADMIN",
    id: "private-id",
  },
  taxonomies: [
    { taxonomy: { type: "TAG", name: "News", slug: "news", id: "private-id" } },
  ],
  cover: {
    url: "/uploads/cover.png",
    alt: "Cover",
    mime: "image/png",
    width: 800,
    height: 600,
    key: "private-key",
    uploadedById: "private-id",
  },
  id: "private-id",
  status: "PUBLISHED",
  parentId: "private-parent",
  layout: "REDIRECT",
  redirectTo: "https://example.test",
  viewCount: 5,
  revisions: [],
};
