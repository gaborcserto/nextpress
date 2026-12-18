DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nextpress_dev_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "MediaFolder" TO nextpress_dev_api;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "MediaVariant", "MediaVariantLease" TO nextpress_dev_api;
    GRANT SELECT, INSERT ON TABLE "MediaVariantAttemptFile" TO nextpress_dev_api;
    GRANT UPDATE ("title") ON TABLE "Media" TO nextpress_dev_api;
  END IF;
END
$$;
