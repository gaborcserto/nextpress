-- Carousel visibility and the featured layout are Home page settings. Each template keeps its own
-- carousel choice, so the Minimal and Magazine values are copied separately onto the Home page.
-- Only the Home page receives them. The old keys in SiteSettings.templateSettings are left in place
-- and ignored, so nothing is discarded, and sidebar visibility stays in Appearance.
UPDATE "Page" AS page
SET "homepageComposition" = jsonb_set(
  jsonb_set(
    COALESCE(page."homepageComposition", '{}'::jsonb),
    '{carousel}',
    COALESCE(page."homepageComposition" -> 'carousel', '{}'::jsonb) || jsonb_build_object(
      'visibleOn', jsonb_build_object(
        'minimal',
        CASE WHEN jsonb_typeof(settings."templateSettings" #> '{minimal,showCarousel}') = 'boolean'
          THEN (settings."templateSettings" #>> '{minimal,showCarousel}')::boolean
          ELSE false END,
        'magazine',
        CASE WHEN jsonb_typeof(settings."templateSettings" #> '{magazine,showCarousel}') = 'boolean'
          THEN (settings."templateSettings" #>> '{magazine,showCarousel}')::boolean
          ELSE true END
      )
    )
  ),
  '{featured}',
  COALESCE(page."homepageComposition" -> 'featured', '{}'::jsonb) || jsonb_build_object(
    'layout',
    CASE WHEN settings."templateSettings" #>> '{magazine,featuredLayout}' IN ('lead', 'balanced', 'briefs')
      THEN settings."templateSettings" #>> '{magazine,featuredLayout}'
      ELSE 'lead' END
  )
)
FROM "SiteSettings" AS settings
WHERE settings.id = 'default'
  AND page.layout = 'HOME';
