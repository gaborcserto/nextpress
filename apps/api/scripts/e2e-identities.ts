import { prisma } from "@nextpress/db";
import { loadApiEnvironment } from "@nextpress/db/api-environment";
import { resolveDatabase } from "@nextpress/db/database-config";
import { passwordSchema } from "@nextpress/shared/auth-policy";
import { hashPassword } from "better-auth/crypto";

// Disposable E2E administrators. Each spec file signs in as its own identity so
// per-user mutation budgets, which live in the API process, are not shared across
// files that run in one server session. Test-only: refuses anything but the
// guarded disposable database created by scripts/e2e.mjs.
const identityDatabase = "nextpress_e2e";
const emailDomain = "example.invalid";
const slugPattern = /^[a-z0-9-]+$/;

loadApiEnvironment();

async function seedIdentities(slugs: string[]) {
  if (process.env.NEXTPRESS_E2E_IDENTITIES !== "1") {
    throw new Error("E2E identities require NEXTPRESS_E2E_IDENTITIES=1");
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("E2E identities are never seeded in production");
  }

  const { target } = resolveDatabase(process.env);

  if (target.database !== identityDatabase) {
    throw new Error(
      `E2E identities require the ${identityDatabase} database, not ${target.database}`,
    );
  }

  const password = passwordSchema.parse(process.env.ADMIN_PASSWORD);
  const hash = await hashPassword(password);

  const adminRole = await prisma.role.findUniqueOrThrow({
    where: { name: "ADMIN" },
    select: { id: true },
  });

  for (const slug of slugs) {
    const email = `e2e-${slug}@${emailDomain}`;
    const user = await prisma.user.upsert({
      where: { email },
      create: {
        email,
        name: `E2E ${slug}`,
        role: { connect: { id: adminRole.id } },
        emailVerified: true,
      },
      update: {
        role: { connect: { id: adminRole.id } },
        emailVerified: true,
      },
      select: { id: true },
    });

    const credential = await prisma.account.findFirst({
      where: { userId: user.id, provider: "credential" },
      select: { id: true },
    });

    if (credential) {
      await prisma.account.update({
        where: { id: credential.id },
        data: { password: hash },
      });
    } else {
      await prisma.account.create({
        data: {
          userId: user.id,
          provider: "credential",
          providerAccountId: user.id,
          password: hash,
        },
      });
    }
  }

  return slugs.length;
}

const slugs = process.argv.slice(2);

if (slugs.length === 0 || slugs.some((slug) => !slugPattern.test(slug))) {
  console.error("Usage: e2e-identities.ts <lowercase-slug>...");
  process.exitCode = 1;
} else {
  seedIdentities(slugs)
    .then((count) => {
      console.log(`E2E administrator identities ready: ${count}`);
    })
    .catch((error: unknown) => {
      console.error(
        error instanceof Error ? error.message : "E2E identity seeding failed",
      );
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
