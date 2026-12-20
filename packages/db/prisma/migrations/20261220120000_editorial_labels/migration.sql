-- Optional editorial label for stories (Exclusive, Opinion, Analysis, Live). It is independent of
-- categories and tags. Existing rows stay NULL, which means "no label", so no backfill is needed.
CREATE TYPE "EditorialLabel" AS ENUM ('EXCLUSIVE', 'OPINION', 'ANALYSIS', 'LIVE');

ALTER TABLE "Page" ADD COLUMN "editorialLabel" "EditorialLabel";

-- Revisions keep the label so a restored revision brings back the label it had.
ALTER TABLE "PageRevision" ADD COLUMN "editorialLabel" "EditorialLabel";
