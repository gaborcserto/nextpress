DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nextpress_dev_api') THEN
    GRANT SELECT ("mediaId") ON TABLE "ContentRevisionMedia" TO nextpress_dev_api;
    GRANT SELECT ("targetId") ON TABLE "NPWorkingMedia" TO nextpress_dev_api;
    GRANT SELECT ("aggregate") ON TABLE "ContentRevision", "NPWorkingRevision" TO nextpress_dev_api;
  END IF;
END
$$;
