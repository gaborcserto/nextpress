-- Persist reading time so public list queries no longer load article bodies.
-- Existing rows stay NULL until `npm --workspace @nextpress/db run backfill:reading-minutes`
-- computes them with the shared readingMinutes algorithm.
ALTER TABLE "Page" ADD COLUMN "readingMinutes" INTEGER;
