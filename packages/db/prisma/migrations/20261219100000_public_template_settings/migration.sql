-- Retire the Blog template and its Classic, Modern and Minimal presets.
-- Classic and Modern never showed a sidebar; the Minimal preset did. Keep that
-- behaviour as Minimal's sidebar setting so the saved configuration is not discarded.
ALTER TABLE "SiteSettings" ADD COLUMN "templateSettings" JSONB NOT NULL DEFAULT '{}';

UPDATE "SiteSettings"
SET
  "templateSettings" = jsonb_build_object(
    'minimal',
    jsonb_build_object(
      'accent', 'burnt-orange',
      'showCarousel', false,
      'showSidebar', "stylePreset" = 'minimal'
    )
  ),
  "websiteTemplate" = CASE
    WHEN "websiteTemplate" = 'blog' THEN 'minimal'
    ELSE "websiteTemplate"
  END;

ALTER TABLE "SiteSettings" DROP COLUMN "stylePreset";
ALTER TABLE "SiteSettings" ALTER COLUMN "websiteTemplate" SET DEFAULT 'minimal';
