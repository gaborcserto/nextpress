-- Search indexing and RSS preferences. Existing rows take the documented defaults on read.
ALTER TABLE "SiteSettings" ADD COLUMN "discoverySettings" JSONB NOT NULL DEFAULT '{}';
