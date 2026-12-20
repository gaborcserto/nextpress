-- Editorial homepage composition and the site announcement are stored as validated JSON.
-- Empty objects mean "use defaults", so existing installations keep the automatic homepage
-- and no announcement is shown.
ALTER TABLE "SiteSettings" ADD COLUMN "homepageSettings" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "SiteSettings" ADD COLUMN "announcementSettings" JSONB NOT NULL DEFAULT '{}';
