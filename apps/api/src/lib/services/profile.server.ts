import { prisma } from "@nextpress/db/src/client";
import { isRole } from "@nextpress/shared/roles";

import { authorContentStats } from "@/lib/repos/author-stats";

import type { Prisma } from "@nextpress/db/generated/prisma/client";
import type {
  AdminUserListItem,
  AuthorContentStats,
  Profile,
  ProfileUpdate,
} from "@nextpress/shared/api-contracts";

import type { ContentActor } from "@/lib/auth/content-access";

const profileSelect = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  createdAt: true,
  image: true,
  firstName: true,
  lastName: true,
  website: true,
  biography: true,
  role: { select: { name: true } },
  avatarMedia: { select: { id: true, url: true, alt: true } },
} satisfies Prisma.UserSelect;

const adminListSelect = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  createdAt: true,
  updatedAt: true,
  image: true,
  role: { select: { name: true } },
  avatarMedia: { select: { id: true, url: true, alt: true } },
} satisfies Prisma.UserSelect;

type ProfileRow = Prisma.UserGetPayload<{ select: typeof profileSelect }>;
type AdminListRow = Prisma.UserGetPayload<{ select: typeof adminListSelect }>;

export class InvalidAvatarError extends Error {
  constructor() {
    super("Avatar must be an image from the Media Library");
    this.name = "InvalidAvatarError";
  }
}

function toRole(name: string | undefined) {
  return isRole(name) ? name : null;
}

const zeroStats: AuthorContentStats = { posts: 0, pages: 0, drafts: 0 };

/** A local Media Library avatar wins; otherwise the provider image from sign-in is shown. */
export function resolveAvatarUrl(user: {
  image: string | null;
  avatarMedia: { url: string } | null;
}) {
  return user.avatarMedia?.url ?? user.image ?? null;
}

/** The avatar a signed-in user should see in the header, resolved on the server. */
export async function sessionAvatarUrl(userId: string, image: string | null) {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarMedia: { select: { url: true } } },
  });

  return row?.avatarMedia?.url ?? image ?? null;
}

function toProfile(row: ProfileRow, stats: AuthorContentStats): Profile {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    createdAt: row.createdAt.toISOString(),
    role: toRole(row.role?.name),
    image: row.image,
    avatar: row.avatarMedia,
    firstName: row.firstName,
    lastName: row.lastName,
    website: row.website,
    biography: row.biography,
    stats,
  };
}

/** The profile of one account, with its content counts as the viewer may see them. */
export async function readProfile(
  userId: string,
  actor: ContentActor,
): Promise<Profile | null> {
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: profileSelect,
  });

  if (!row) {
    return null;
  }

  const stats = await authorContentStats([userId], actor);

  return toProfile(row, stats.get(userId) ?? zeroStats);
}

/**
 * Writes the editable profile fields. The data object is built from named fields only, so no other
 * column (role, identity, sessions, provider image) can be reached from a request body.
 */
export async function writeProfile(
  userId: string,
  update: ProfileUpdate,
  actor: ContentActor,
): Promise<Profile | null> {
  if (update.avatarMediaId) {
    await requireAvatarMedia(update.avatarMediaId);
  }

  const data: Prisma.UserUpdateInput = {};

  if (update.name !== undefined) {
    data.name = update.name;
  }

  if (update.firstName !== undefined) {
    data.firstName = update.firstName;
  }

  if (update.lastName !== undefined) {
    data.lastName = update.lastName;
  }

  if (update.website !== undefined) {
    data.website = update.website;
  }

  if (update.biography !== undefined) {
    data.biography = update.biography;
  }

  if (update.avatarMediaId !== undefined) {
    data.avatarMedia = update.avatarMediaId
      ? { connect: { id: update.avatarMediaId } }
      : { disconnect: true };
  }

  const exists = await prisma.user.count({ where: { id: userId } });

  if (exists === 0) {
    return null;
  }

  const row =
    Object.keys(data).length === 0
      ? await prisma.user.findUniqueOrThrow({
          where: { id: userId },
          select: profileSelect,
        })
      : await prisma.user.update({
          where: { id: userId },
          data,
          select: profileSelect,
        });

  const stats = await authorContentStats([userId], actor);

  return toProfile(row, stats.get(userId) ?? zeroStats);
}

// Only an image that is not part of unpublished private work may become a public-facing avatar.
async function requireAvatarMedia(mediaId: string) {
  const media = await prisma.media.findFirst({
    where: {
      id: mediaId,
      mime: { startsWith: "image/" },
      privateWorkingReferences: { none: {} },
    },
    select: { id: true },
  });

  if (!media) {
    throw new InvalidAvatarError();
  }
}

/** The Users list: identity, verification, role, avatar and content counts for every account in one pass. */
export async function listAdminUsers(
  actor: ContentActor,
  take: number,
): Promise<AdminUserListItem[]> {
  const rows: AdminListRow[] = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    take,
    select: adminListSelect,
  });

  const stats = await authorContentStats(
    rows.map((row) => row.id),
    actor,
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    roleName: toRole(row.role?.name),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    image: row.image,
    avatar: row.avatarMedia,
    stats: stats.get(row.id) ?? zeroStats,
  }));
}
