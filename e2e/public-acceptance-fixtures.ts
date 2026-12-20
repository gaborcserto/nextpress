import { crc32, deflateSync } from "node:zlib";

/**
 * Representative public content for visual acceptance. The data is disposable:
 * it is seeded only into the guarded E2E database and removed with that container.
 */

export const acceptanceCategories = [
  { slug: "acceptance-design", name: "Design" },
  { slug: "acceptance-engineering", name: "Engineering" },
  { slug: "acceptance-notes", name: "Field notes" },
] as const;

export const acceptanceTags = [
  "Accessibility",
  "Typography",
  "Editorial workflow",
  "Performance",
  "Media",
] as const;

/** Image shapes cover portrait, landscape and square proportions for masonry and cards. */
export const acceptanceImages = [
  {
    key: "portrait",
    width: 600,
    height: 900,
    hue: 210,
    alt: "Portrait study in blue",
    caption: "Portrait study, blue light",
  },
  {
    key: "landscape",
    width: 1200,
    height: 700,
    hue: 20,
    alt: "Wide coastal panorama",
    caption: "Wide coastal panorama",
  },
  {
    key: "square",
    width: 800,
    height: 800,
    hue: 150,
    alt: "Square geometric tile",
    caption: "Square tile",
  },
  {
    key: "tall",
    width: 500,
    height: 1000,
    hue: 280,
    alt: "Tall sculpture",
    caption: "Tall sculpture at dusk",
  },
  {
    key: "wide",
    width: 1400,
    height: 800,
    hue: 60,
    alt: "Wide meadow",
    caption: "",
  },
  {
    key: "small",
    width: 320,
    height: 240,
    hue: 330,
    alt: "Small still life",
    caption: "Small still life",
  },
] as const;

export type AcceptanceImageKey = (typeof acceptanceImages)[number]["key"];

type Paragraph = string;

export const acceptancePosts = [
  {
    slug: "acceptance-long-title-article",
    title:
      "A long editorial headline that has to wrap across several lines on narrow screens without breaking the layout of the carousel or the masonry cards",
    summary:
      "Short descriptions read well, but long standfirsts test how the summary wraps beside the cover image and inside the newspaper-style grid cards.",
    cover: "landscape" as AcceptanceImageKey | null,
    category: "acceptance-design",
    tags: ["Typography", "Accessibility"],
    body: [
      "A content editor is most useful when the document it saves has a stable shape. This article exercises paragraphs, headings, quotations and lists in one place.",
      "Rich content keeps structure, so the public renderer can produce semantic HTML from validated data instead of trusting free-form markup.",
      "Long words such as internationalisation, accessibility-conscious, and reproducibility should wrap without pushing the column wider than the viewport on phones.",
    ],
    heading: "One representation across the stack",
    quote:
      "Content should be data the application understands, not a string that bypasses its rules.",
    list: ["Validated blocks", "Stable identifiers", "Predictable rendering"],
  },
  {
    slug: "acceptance-short-note",
    title: "Quick note",
    summary: "",
    cover: "square" as AcceptanceImageKey | null,
    category: "acceptance-notes",
    tags: ["Media"],
    body: [
      "A short note without a summary, used to check compact cards and text-only layouts.",
    ],
    heading: "",
    quote: "",
    list: [],
  },
  {
    slug: "acceptance-text-only-story",
    title: "Text-only story for the list",
    summary:
      "Stories without a cover keep their place in the grid and the list.",
    cover: null,
    category: "acceptance-engineering",
    tags: ["Performance", "Editorial workflow"],
    body: [
      "This story has no cover image. Carousel slides, featured stories and cards must still read clearly without a photograph.",
      "The text-only card is used to check that the headline and summary keep their hierarchy when the image column is absent.",
    ],
    heading: "Without a photograph",
    quote: "",
    list: ["Headline first", "Summary second", "Metadata last"],
  },
  {
    slug: "acceptance-portrait-cover",
    title: "Portrait cover for the featured layout",
    summary:
      "A tall cover checks how the featured and carousel crops handle portrait photography.",
    cover: "portrait" as AcceptanceImageKey | null,
    category: "acceptance-design",
    tags: ["Typography"],
    body: [
      "Portrait photography should crop to the frame without stretching or leaving gaps.",
    ],
    heading: "",
    quote: "",
    list: [],
  },
  {
    slug: "acceptance-tall-cover-feature",
    title: "Tall sculpture and the reading column",
    summary:
      "Verifies that tall images keep their natural ratio inside the article column.",
    cover: "tall" as AcceptanceImageKey | null,
    category: "acceptance-notes",
    tags: ["Media", "Performance"],
    body: [
      "Natural aspect ratios keep the photograph honest. The reading column must stay readable beside the sidebar.",
      "Captions and alternative text stay with the image in both templates.",
    ],
    heading: "Natural ratios",
    quote: "Images should be shown as they were made.",
    list: [],
  },
  {
    slug: "acceptance-square-tile",
    title: "Square tile story",
    summary:
      "A square image sits between wide and tall photographs in the grid.",
    cover: "square" as AcceptanceImageKey | null,
    category: "acceptance-engineering",
    tags: ["Accessibility"],
    body: [
      "Square photographs fit the card rhythm without forcing a crop that hides the subject.",
    ],
    heading: "",
    quote: "",
    list: [],
  },
  {
    slug: "acceptance-wide-meadow",
    title: "Wide meadow and the carousel",
    summary:
      "Wide images fill the carousel frame at tablet and desktop widths.",
    cover: "wide" as AcceptanceImageKey | null,
    category: "acceptance-notes",
    tags: ["Typography", "Editorial workflow"],
    body: [
      "Carousel slides should keep the image and headline together while the controls stay reachable.",
    ],
    heading: "",
    quote: "",
    list: [],
  },
  {
    slug: "acceptance-editorial-workflow",
    title: "Editorial workflow from draft to publication",
    summary: "The workflow article gives the archive a second page of content.",
    cover: "small" as AcceptanceImageKey | null,
    category: "acceptance-engineering",
    tags: ["Editorial workflow"],
    body: [
      "Drafts stay private until publication. Revisions keep the working copy separate from the published version.",
    ],
    heading: "",
    quote: "",
    list: [],
  },
  {
    slug: "acceptance-performance-notes",
    title: "Performance notes for public pages",
    summary:
      "Responsive images, font loading and motion limits keep the public site quick on phones.",
    cover: "landscape" as AcceptanceImageKey | null,
    category: "acceptance-design",
    tags: ["Performance"],
    body: [
      "Responsive images use the browser's selection of variants, so small screens do not download the largest file.",
    ],
    heading: "",
    quote: "",
    list: [],
  },
] as const;

export const acceptanceGalleryImages: readonly AcceptanceImageKey[] = [
  "portrait",
  "landscape",
  "square",
  "tall",
  "wide",
  "small",
];

export const acceptanceGalleryIntro: Paragraph =
  "A gallery page with formatted introductory text above a single masonry block of mixed proportions.";

/** Solid PNG of the given size; enough for layout and aspect-ratio verification. */
export function acceptancePng(
  width: number,
  height: number,
  hue: number,
): Buffer {
  const rows: Buffer[] = [];

  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    row[0] = 0;

    for (let x = 0; x < width; x++) {
      const band = Math.floor(((x + y) / (width + height)) * 255);
      row.set([(hue + band) % 256, 120 + (band % 100), 255 - band], 1 + x * 3);
    }

    rows.push(row);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(typeAndData) >>> 0, 0);

  return Buffer.concat([length, typeAndData, checksum]);
}

async function seedCategories() {
  const { prisma } = await import("@nextpress/db/src/client");

  try {
    const created: Record<string, string> = {};

    for (const category of acceptanceCategories) {
      const row = await prisma.taxonomy.upsert({
        where: { slug: category.slug },
        create: { type: "CATEGORY", slug: category.slug, name: category.name },
        update: { name: category.name },
        select: { id: true },
      });
      created[category.slug] = row.id;
    }

    console.log(JSON.stringify(created));
  } finally {
    await prisma.$disconnect();
  }
}

/** Category assignments are page-taxonomy rows; the Post API only accepts tags, so the fixture links them here. */
async function linkCategories(assignments: Record<string, string>) {
  const { prisma } = await import("@nextpress/db/src/client");

  try {
    const pages = await prisma.page.findMany({
      where: { slug: { in: Object.keys(assignments) } },
      select: { id: true, slug: true },
    });

    const taxonomies = await prisma.taxonomy.findMany({
      where: { type: "CATEGORY", slug: { in: Object.values(assignments) } },
      select: { id: true, slug: true },
    });
    const taxonomyBySlug = new Map(taxonomies.map((row) => [row.slug, row.id]));
    const rows = pages.flatMap((page) => {
      const taxonomyId = taxonomyBySlug.get(assignments[page.slug] ?? "");

      return taxonomyId ? [{ pageId: page.id, taxonomyId }] : [];
    });

    await prisma.pageOnTaxonomy.createMany({
      data: rows,
      skipDuplicates: true,
    });
    console.log(JSON.stringify({ linked: rows.length }));
  } finally {
    await prisma.$disconnect();
  }
}

// Only the seeding commands run the database client; importing the module for data stays side-effect free.
const [command, argument] = process.argv.slice(2);

if (command === "categories") {
  void seedCategories();
}

if (command === "link" && argument) {
  void linkCategories(JSON.parse(argument) as Record<string, string>);
}
