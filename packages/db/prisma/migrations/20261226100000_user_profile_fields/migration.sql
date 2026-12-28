-- Personal profile fields and the local avatar reference. Every column is nullable, so existing
-- accounts keep their values and no display name is split into first and last names.
ALTER TABLE "User"
  ADD COLUMN "firstName" VARCHAR(100),
  ADD COLUMN "lastName" VARCHAR(100),
  ADD COLUMN "website" VARCHAR(2048),
  ADD COLUMN "biography" VARCHAR(2000),
  ADD COLUMN "avatarMediaId" TEXT;

-- Deleting a library item clears the avatar and restores the provider image or initials.
ALTER TABLE "User"
  ADD CONSTRAINT "User_avatarMediaId_fkey" FOREIGN KEY ("avatarMediaId") REFERENCES "Media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Runtime grants for the development API role, applied only when that role exists (see the V1 migration).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nextpress_dev_api') THEN
    GRANT UPDATE ("name", "firstName", "lastName", "website", "biography", "avatarMediaId") ON TABLE "User" TO nextpress_dev_api;
  END IF;
END
$$;
