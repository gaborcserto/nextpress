import { beforeEach, describe, expect, it, vi } from "vitest";

const { prisma, statsFor } = vi.hoisted(() => ({
  prisma: {
    user: {
      count: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
    },
    media: { findFirst: vi.fn() },
  },
  statsFor: vi.fn(),
}));

vi.mock("@nextpress/db/src/client", () => ({ prisma }));
vi.mock("@/lib/repos/author-stats", () => ({ authorContentStats: statsFor }));

import {
  InvalidAvatarError,
  listAdminUsers,
  resolveAvatarUrl,
  writeProfile,
} from "./profile.server";

const actor = { id: "user-1", role: "AUTHOR" as const };
const storedRow = {
  id: "user-1",
  name: "Ada",
  email: "ada@example.test",
  emailVerified: true,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  image: "https://provider.example.test/ada.png",
  firstName: null,
  lastName: null,
  website: null,
  biography: null,
  role: { name: "AUTHOR" },
  avatarMedia: null,
};

describe("profile service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.user.count.mockResolvedValue(1);
    prisma.user.update.mockResolvedValue(storedRow);
    prisma.user.findUniqueOrThrow.mockResolvedValue(storedRow);
    prisma.media.findFirst.mockResolvedValue({ id: "media-1" });
    statsFor.mockResolvedValue(
      new Map([["user-1", { posts: 2, pages: 1, drafts: 3 }]]),
    );
  });

  it("writes only the named profile fields, so role and identity cannot be reached", async () => {
    await writeProfile(
      "user-1",
      { name: "Ada Byron", firstName: "Ada", website: "https://ada.test" },
      actor,
    );

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: {
        name: "Ada Byron",
        firstName: "Ada",
        website: "https://ada.test",
      },
      select: expect.any(Object),
    });
    const data = prisma.user.update.mock.calls[0][0].data;
    expect(data).not.toHaveProperty("role");
    expect(data).not.toHaveProperty("image");
    expect(data).not.toHaveProperty("email");
  });

  it("connects a local avatar only when it is an image outside private work", async () => {
    await writeProfile("user-1", { avatarMediaId: "media-1" }, actor);

    expect(prisma.media.findFirst).toHaveBeenCalledWith({
      where: {
        id: "media-1",
        mime: { startsWith: "image/" },
        privateWorkingReferences: { none: {} },
      },
      select: { id: true },
    });
    expect(prisma.user.update.mock.calls[0][0].data.avatarMedia).toEqual({
      connect: { id: "media-1" },
    });
  });

  it("rejects an avatar that is not an eligible image and writes nothing", async () => {
    prisma.media.findFirst.mockResolvedValue(null);

    await expect(
      writeProfile("user-1", { avatarMediaId: "pdf-or-private" }, actor),
    ).rejects.toBeInstanceOf(InvalidAvatarError);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("clears the local avatar on null, which restores the provider image", async () => {
    await writeProfile("user-1", { avatarMediaId: null }, actor);

    expect(prisma.user.update.mock.calls[0][0].data.avatarMedia).toEqual({
      disconnect: true,
    });
  });

  it("returns null for an account that does not exist", async () => {
    prisma.user.count.mockResolvedValue(0);

    expect(await writeProfile("missing", { name: "Nobody" }, actor)).toBeNull();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("returns the stored profile without writing when the update is empty", async () => {
    const profile = await writeProfile("user-1", {}, actor);

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(profile).toMatchObject({
      id: "user-1",
      role: "AUTHOR",
      stats: { posts: 2, pages: 1, drafts: 3 },
    });
  });

  it("prefers the local avatar over the provider image, and falls back to the provider image", () => {
    expect(
      resolveAvatarUrl({
        image: "https://provider.example.test/a.png",
        avatarMedia: { url: "/uploads/local.webp" },
      }),
    ).toBe("/uploads/local.webp");
    expect(
      resolveAvatarUrl({
        image: "https://provider.example.test/a.png",
        avatarMedia: null,
      }),
    ).toBe("https://provider.example.test/a.png");
    expect(resolveAvatarUrl({ image: null, avatarMedia: null })).toBeNull();
  });

  it("gives the Users list one statistics pass for every account, not one query per row", async () => {
    prisma.user.findMany.mockResolvedValue([
      { ...storedRow, updatedAt: new Date(), role: null },
      { ...storedRow, id: "user-2", updatedAt: new Date() },
    ]);
    statsFor.mockResolvedValue(new Map());

    const users = await listAdminUsers(actor, 500);

    expect(statsFor).toHaveBeenCalledTimes(1);
    expect(statsFor).toHaveBeenCalledWith(["user-1", "user-2"], actor);
    expect(users[0]).toMatchObject({ roleName: null, stats: { posts: 0 } });
  });
});
