import { prisma } from "@nextpress/db";
import {
  EMPTY_RICH_CONTENT,
  pageLayouts,
  readingMinutesFromContent,
} from "@nextpress/shared/content";

const HOMEPAGE_SLUG = "home";

/**
 * Returns the system Homepage id, creating the Homepage when the installation has none. This is the
 * only supported way to create it: ordinary create, update, draft and revision paths refuse the
 * Homepage layout. Repeated and concurrent runs leave one Homepage, because a losing insert is
 * resolved to the Homepage that another run created.
 */
export async function ensureSystemHomepage(): Promise<string> {
  const existing = await findSystemHomepageId();

  if (existing) {
    return existing;
  }

  try {
    return await createSystemHomepage();
  } catch (error) {
    const winner = await findSystemHomepageId();

    if (winner) {
      return winner;
    }

    throw error;
  }
}

/**
 * The page and its first revision commit together, so history starts at installation. The script
 * cannot import the server-only revision writer, so the revision row is written here.
 */
export async function createSystemHomepage(): Promise<string> {
  const slugOwner = await prisma.page.findUnique({
    where: { slug: HOMEPAGE_SLUG },
    select: { id: true },
  });

  if (slugOwner) {
    throw new Error("The slug home is used by a page that is not the Homepage");
  }

  const publishedAt = new Date();

  return prisma.$transaction(async (tx) => {
    const homepage = await tx.page.create({
      data: {
        type: "PAGE",
        layout: pageLayouts.home,
        status: "PUBLISHED",
        slug: HOMEPAGE_SLUG,
        title: "Home",
        content: EMPTY_RICH_CONTENT,
        readingMinutes: readingMinutesFromContent(EMPTY_RICH_CONTENT),
        publishedAt,
      },
      select: { id: true, workingVersion: true },
    });

    await tx.pageRevision.create({
      data: {
        pageId: homepage.id,
        authorId: null,
        title: "Home",
        slug: HOMEPAGE_SLUG,
        excerpt: null,
        content: EMPTY_RICH_CONTENT,
        layout: pageLayouts.home,
        editorialLabel: null,
        pageDocument: null,
        taxonomies: { tagIds: [], categoryIds: [] },
        workingVersion: homepage.workingVersion,
        status: "PUBLISHED",
        publishedAt,
        note: null,
      },
    });

    return homepage.id;
  });
}

async function findSystemHomepageId() {
  const homepage = await prisma.page.findFirst({
    where: { type: "PAGE", layout: pageLayouts.home },
    select: { id: true },
  });

  return homepage?.id ?? null;
}
