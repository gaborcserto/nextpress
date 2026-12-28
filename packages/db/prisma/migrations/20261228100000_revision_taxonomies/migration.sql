-- Tag and category assignments recorded with each revision. Existing revisions keep NULL, which means
-- their taxonomy assignments were not recorded; restoring one leaves the current assignments in place.
ALTER TABLE "PageRevision" ADD COLUMN "taxonomies" JSONB;
