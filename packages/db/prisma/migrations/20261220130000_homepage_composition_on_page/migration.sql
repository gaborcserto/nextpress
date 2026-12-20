-- Homepage composition belongs to the Home page: it is drafted, published and revised with that page.
-- Existing installations keep their configuration: a single Home page receives the current
-- SiteSettings.homepageSettings value when it has no composition yet. Rows that were never
-- configured ('{}') are left NULL, which means the automatic homepage.
ALTER TABLE "Page" ADD COLUMN "homepageComposition" JSONB;
ALTER TABLE "PageRevision" ADD COLUMN "homepageComposition" JSONB;

UPDATE "Page" AS page
SET "homepageComposition" = settings."homepageSettings"
FROM "SiteSettings" AS settings
WHERE settings.id = 'default'
  AND page.layout = 'HOME'
  AND page."homepageComposition" IS NULL
  AND settings."homepageSettings" <> '{}'::jsonb;
