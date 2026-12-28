-- Media metadata edits write title, alt, caption and description, and Prisma sets updatedAt on every update.
-- The v1 migration grants only title and folderId, so the runtime role could not save metadata.
-- Column-level grants only; the grants are skipped when the development API role is absent.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nextpress_dev_api') THEN
    GRANT UPDATE ("title", "alt", "caption", "description", "updatedAt") ON TABLE "Media" TO nextpress_dev_api;
  END IF;
END
$$;
