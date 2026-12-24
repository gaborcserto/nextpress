import { EMPTY_RICH_CONTENT } from "@nextpress/shared/content";
import { vi, beforeEach } from "vitest";

import { actionLimits } from "@/lib/security/rate-limit.server";

import type { BetterAuthOptions } from "better-auth";

import type { RoleName } from "@/lib/auth/roles";

const doubles = vi.hoisted(() => ({
  prisma: {
    page: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
    taxonomy: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    pageOnTaxonomy: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    pageRevision: { findFirst: vi.fn(), create: vi.fn() },
    user: { findUnique: vi.fn(), updateMany: vi.fn() },
    role: { findUniqueOrThrow: vi.fn() },
    oAuthProvider: { findMany: vi.fn() },
    siteSettings: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
  session: vi.fn(),
  configureAuth: vi.fn<(options: BetterAuthOptions) => unknown>(),
}));

export type Content = ReturnType<typeof content>;
type Filter = {
  id?: string;
  slug?: string;
  type?: string;
  status?: string;
  authorId?: string;
  workingVersion?: number;
  publishedAt?: null | { lte: Date };
  OR?: Filter[];
};

export const state: { records: Content[]; role: RoleName | null } = {
  records: [],
  role: null,
};

export const revisionPageId = "c123456789012345678901230";
export const savedRevisionId = "c123456789012345678901231";
export const sourceRevisionId = "c123456789012345678901232";
export const revisionActorId = "c123456789012345678901233";
export const revisionSnapshot = {
  title: "Revision",
  slug: "revision",
  content: EMPTY_RICH_CONTENT,
  excerpt: EMPTY_RICH_CONTENT,
  layout: "STANDARD",
  pageDocument: null,
};

export function content(
  id: string,
  type: "PAGE" | "POST",
  status: "DRAFT" | "PUBLISHED",
  authorId = "author-1",
) {
  return {
    id,
    type,
    status,
    authorId,
    slug: `${id}-slug`,
    title: id,
    content: "",
    excerpt: "",
    layout: "STANDARD" as const,
    cover: null,
    gallery: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    coverId: null,
    viewCount: 0,
    uniqueViewCount: 0,
    workingVersion: 0,
    pageDocument: null,
    likeCount: 0,
    lastViewedAt: null,
    publishedAt: null as Date | null,
    parentId: null,
    inHeaderMenu: false,
    inFooterMenu: false,
    listingKind: null,
    listingTaxonomyId: null,
    eventStart: null,
    eventEnd: null,
    eventLocation: null,
    registrationUrl: null,
    redirectTo: null,
  };
}

// Equality, plus Prisma's `{ not }` filter that the list queries use to leave out the Homepage.
function matchesField(actual: unknown, condition: unknown): boolean {
  if (
    condition !== null &&
    typeof condition === "object" &&
    "not" in condition
  ) {
    return actual !== condition.not;
  }

  return actual === condition;
}

function matches(item: Content, where: Filter): boolean {
  const { OR, publishedAt, ...fields } = where;

  return (
    Object.entries(fields).every(([key, value]) =>
      matchesField(item[key as keyof Content], value),
    ) &&
    (publishedAt === undefined ||
      (publishedAt === null
        ? item.publishedAt === null
        : item.publishedAt !== null && item.publishedAt <= publishedAt.lte)) &&
    (!OR || OR.some((condition) => matches(item, condition)))
  );
}

export function request(method = "GET", body?: unknown, query = "") {
  return new Request(`http://localhost:49101/api/test${query}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      origin: "http://localhost:49101",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
  });
}

export function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

/** Each test starts from empty stores, cleared mocks and the default role. */
export function registerContentAccessHarness() {
  beforeEach(() => {
    actionLimits.clear();
    vi.resetAllMocks();
    resetFakeStores();
    mockSessionAndUsers();
    mockPageStore();
    mockTaxonomyStore();
  });
}

function resetFakeStores() {
  state.role = null;
  state.records = [
    content("page-draft", "PAGE", "DRAFT"),
    content("page-live", "PAGE", "PUBLISHED"),
    content("post-draft", "POST", "DRAFT"),
    content("post-live", "POST", "PUBLISHED"),
    content("other-page", "PAGE", "DRAFT", "other-author"),
    content("other-post", "POST", "DRAFT", "other-author"),
  ];
}

function mockSessionAndUsers() {
  session.mockImplementation(async () =>
    state.role ? { user: { id: "author-1" } } : null,
  );
  prisma.user.findUnique.mockImplementation(async () => ({
    roleId: "role-id",
    role: { name: state.role },
  }));
  prisma.role.findUniqueOrThrow.mockResolvedValue({ id: "subscriber-role" });
  prisma.oAuthProvider.findMany.mockResolvedValue([]);
  prisma.$transaction.mockImplementation(
    async (callback: (tx: typeof prisma) => unknown) => callback(prisma),
  );
  prisma.siteSettings.findUnique.mockResolvedValue({
    defaultUserRole: "ADMIN",
  });
}

function mockPageStore() {
  mockPageReads();
  mockPageWrites();
}

function mockPageReads() {
  prisma.page.findUnique.mockImplementation(
    async ({ where }: { where: Filter }) =>
      state.records.find((item) => matches(item, where)) ?? null,
  );
  prisma.page.findFirst.mockImplementation(
    async ({ where }: { where: Filter }) =>
      state.records.find((item) => matches(item, where)) ?? null,
  );
  prisma.page.findMany.mockImplementation(
    async ({ where }: { where: Filter }) =>
      state.records.filter((item) => matches(item, where)),
  );
  prisma.page.count.mockImplementation(
    async ({ where }: { where: Filter }) =>
      state.records.filter((item) => matches(item, where)).length,
  );
  prisma.page.findUniqueOrThrow.mockImplementation(
    async ({ where }: { where: Filter }) => {
      const item = state.records.find((item) => matches(item, where));

      if (!item) {
        throw new Error("Record not found");
      }

      return item;
    },
  );
}

function mockPageWrites() {
  prisma.page.update.mockImplementation(
    async ({
      where,
      data,
    }: {
      where: Filter;
      data: Omit<Partial<Content>, "workingVersion"> & {
        workingVersion?: { increment: number };
      };
    }) => {
      const item = state.records.find((item) => matches(item, where));

      if (!item) {
        throw Object.assign(new Error("Record not found"), { code: "P2025" });
      }

      const { workingVersion, ...fields } = data;
      Object.assign(item, fields);

      if (workingVersion) {
        item.workingVersion += workingVersion.increment;
      }

      return item;
    },
  );
  prisma.page.create.mockImplementation(async ({ data }: { data: Content }) => {
    const item = {
      ...content("created", data.type, data.status),
      ...data,
      layout: data.layout ?? "STANDARD",
      inHeaderMenu: data.inHeaderMenu ?? false,
      inFooterMenu: data.inFooterMenu ?? false,
    };
    state.records.push(item);

    return item;
  });
}

function mockTaxonomyStore() {
  prisma.taxonomy.findMany.mockImplementation(
    async ({ where }: { where: { id: { in: string[] }; type: string } }) =>
      where.type === "TAG" && where.id.in.includes("tag-1")
        ? [{ id: "tag-1" }]
        : [],
  );
  prisma.pageOnTaxonomy.findMany.mockResolvedValue([]);
}

export const prisma = doubles.prisma;
export const session = doubles.session;
export const configureAuth = doubles.configureAuth;
