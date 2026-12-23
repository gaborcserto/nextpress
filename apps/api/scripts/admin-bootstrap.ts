import { prisma } from "@nextpress/db";
import { emailSchema } from "@nextpress/shared/auth-policy";
import {
  EMPTY_RICH_CONTENT,
  readingMinutesFromContent,
} from "@nextpress/shared/content";
import { hashPassword } from "better-auth/crypto";

async function ensureRoles() {
  const roles = ["ADMIN", "EDITOR", "AUTHOR", "SUBSCRIBER"] as const;

  for (const name of roles) {
    await prisma.role.upsert({
      where: { name },
      create: { name },
      update: {},
      select: { id: true, name: true },
    });
  }

  return prisma.role.findUniqueOrThrow({
    where: { name: "ADMIN" },
    select: { id: true },
  });
}

async function ensureSiteSettings() {
  const providers = [
    "google",
    "github",
    "apple",
    "facebook",
    "discord",
    "twitter",
  ];

  const settings = await prisma.siteSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      siteName: "NextPress",
      siteDescription: "NextPress admin",
      siteUrl: process.env.NEXT_PUBLIC_SITE_URL || null,
      defaultUserRole: "SUBSCRIBER",
    },
    update: {},
    select: { id: true },
  });

  for (const provider of providers) {
    await prisma.oAuthProvider.upsert({
      where: { provider },
      update: {},
      create: {
        provider,
        settingsId: settings.id,
      },
    });
  }
}

// The Homepage is a required system record. Its content starts empty and is edited in Admin.
async function ensureHomepage() {
  const existing = await prisma.page.findFirst({
    where: { type: "PAGE", layout: "HOME" },
    select: { id: true },
  });

  if (existing) {
    return;
  }

  const slugOwner = await prisma.page.findUnique({
    where: { slug: "home" },
    select: { id: true },
  });

  if (slugOwner) {
    throw new Error("The slug home is used by a page that is not the Homepage");
  }

  await prisma.page.create({
    data: {
      type: "PAGE",
      layout: "HOME",
      status: "PUBLISHED",
      slug: "home",
      title: "Home",
      content: EMPTY_RICH_CONTENT,
      readingMinutes: readingMinutesFromContent(EMPTY_RICH_CONTENT),
      publishedAt: new Date(),
    },
  });
}

export async function bootstrapAdmin(environment: NodeJS.ProcessEnv) {
  const { getAdminBootstrapCredentials } =
    await import("./admin-bootstrap-policy");
  const email = emailSchema.parse(environment.ADMIN_EMAIL);

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  const credential = existing
    ? await prisma.account.findFirst({
        where: { userId: existing.id, provider: "credential" },
        select: { id: true, password: true },
      })
    : null;

  const { password: pass } = getAdminBootstrapCredentials(
    environment,
    !!credential?.password,
  );

  const adminRole = await ensureRoles();

  await ensureSiteSettings();
  await ensureHomepage();

  const hash = pass === null ? null : await hashPassword(pass);

  // Ensure admin user exists
  const admin = await prisma.user.upsert({
    where: { email },
    create: {
      email,
      name: "Admin",
      role: { connect: { id: adminRole.id } },
      emailVerified: true,
    },
    update: {
      role: { connect: { id: adminRole.id } },
      emailVerified: true,
    },
    select: { id: true, email: true },
  });

  // Ensure credential account exists for admin
  if (!credential) {
    await prisma.account.create({
      data: {
        userId: admin.id,
        provider: "credential",
        providerAccountId: admin.id,
        password: hash,
      },
    });
  } else if (!credential.password && hash !== null) {
    // An existing password is never replaced by the configured bootstrap value.
    await prisma.account.update({
      where: { id: credential.id },
      data: { password: hash },
    });
  }

  return { preservedPassword: !!credential?.password };
}
