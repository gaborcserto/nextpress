DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nextpress_dev_api') THEN
    GRANT UPDATE ("folderId") ON TABLE "Media" TO nextpress_dev_api;
  END IF;
END
$$;
