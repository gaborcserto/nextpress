-- Runtime permissions for the restricted application role. The migrations never grant schema ownership,
-- CREATE on the schema, sequence privileges or access to _prisma_migrations. The grants below apply only when
-- the local development runtime role exists; other runtime roles are provisioned by the deployment workflow.

-- The publication lock function is callable only through explicit grants.
REVOKE ALL ON FUNCTION public.np_lock_publication_actor(text) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nextpress_dev_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "MediaFolder" TO nextpress_dev_api;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "MediaVariant", "MediaVariantLease" TO nextpress_dev_api;
    GRANT SELECT, INSERT ON TABLE "MediaVariantAttemptFile" TO nextpress_dev_api;
    GRANT UPDATE ("title", "alt", "caption", "description", "updatedAt") ON TABLE "Media" TO nextpress_dev_api;
    GRANT UPDATE ("folderId") ON TABLE "Media" TO nextpress_dev_api;
    GRANT SELECT ("targetId") ON TABLE "NPWorkingMedia" TO nextpress_dev_api;
    GRANT SELECT ("aggregate") ON TABLE "NPWorkingRevision" TO nextpress_dev_api;
    GRANT UPDATE ("name", "firstName", "lastName", "website", "biography", "avatarMediaId") ON TABLE "User" TO nextpress_dev_api;
  END IF;
END
$$;
