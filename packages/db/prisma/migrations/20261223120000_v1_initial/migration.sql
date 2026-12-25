-- V1 initial schema. Pre-release development migrations were consolidated into this
-- single migration. Existing development databases cannot be upgraded in place.

-- CreateEnum
CREATE TYPE "PageType" AS ENUM ('PAGE', 'POST');

-- CreateEnum
CREATE TYPE "PublishStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "EditorialLabel" AS ENUM ('EXCLUSIVE', 'OPINION', 'ANALYSIS', 'LIVE');

-- CreateEnum
CREATE TYPE "TaxonomyType" AS ENUM ('CATEGORY', 'TAG');

-- CreateEnum
CREATE TYPE "PageLayout" AS ENUM ('STANDARD', 'HOMEPAGE', 'LISTING', 'GALLERY', 'CONTACT', 'LANDING', 'REDIRECT', 'DOWNLOAD', 'CATEGORY_PAGE', 'EVENT_PAGE', 'HOME', 'POSTS');

-- CreateEnum
CREATE TYPE "ListingKind" AS ENUM ('POSTS', 'PRODUCTS', 'EVENTS');

-- CreateEnum
CREATE TYPE "PostListingMode" AS ENUM ('PAGINATION', 'LOAD_MORE');

-- CreateEnum
CREATE TYPE "NavigationLocation" AS ENUM ('header', 'footer', 'sidebar');

-- CreateEnum
CREATE TYPE "NavigationItemKind" AS ENUM ('content', 'taxonomy', 'external', 'internal', 'group');

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "roleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "refresh_token_expires_at" TIMESTAMP(3),
    "access_token" TEXT,
    "expires_at" TIMESTAMP(3),
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "siteName" TEXT NOT NULL DEFAULT 'NextPress',
    "siteDescription" TEXT,
    "siteUrl" TEXT,
    "ogImageUrl" TEXT,
    "postListingMode" "PostListingMode" NOT NULL DEFAULT 'PAGINATION',
    "postsPerPage" INTEGER NOT NULL DEFAULT 10,
    "websiteTemplate" TEXT NOT NULL DEFAULT 'minimal',
    "templateSettings" JSONB NOT NULL DEFAULT '{}',
    "homepageSettings" JSONB NOT NULL DEFAULT '{}',
    "announcementSettings" JSONB NOT NULL DEFAULT '{}',
    "discoverySettings" JSONB NOT NULL DEFAULT '{}',
    "colorMode" TEXT NOT NULL DEFAULT 'light',
    "timeZone" TEXT NOT NULL DEFAULT 'UTC',
    "dateFormat" TEXT NOT NULL DEFAULT 'localized',
    "timeFormat" TEXT NOT NULL DEFAULT '24h',
    "defaultUserRole" TEXT NOT NULL DEFAULT 'SUBSCRIBER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OAuthProvider" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "clientId" TEXT,
    "clientSecret" TEXT,
    "settingsId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OAuthProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Page" (
    "id" TEXT NOT NULL,
    "type" "PageType" NOT NULL,
    "status" "PublishStatus" NOT NULL DEFAULT 'DRAFT',
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "excerpt" TEXT,
    "content" TEXT NOT NULL,
    "readingMinutes" INTEGER,
    "editorialLabel" "EditorialLabel",
    "homepageComposition" JSONB,
    "pageDocument" TEXT,
    "workingVersion" INTEGER NOT NULL DEFAULT 0,
    "layout" "PageLayout" NOT NULL DEFAULT 'STANDARD',
    "coverId" TEXT,
    "authorId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "inHeaderMenu" BOOLEAN NOT NULL DEFAULT false,
    "inFooterMenu" BOOLEAN NOT NULL DEFAULT false,
    "siblingOrder" INTEGER NOT NULL DEFAULT 0,
    "parentId" TEXT,
    "listingKind" "ListingKind",
    "listingTaxonomyId" TEXT,
    "eventStart" TIMESTAMP(3),
    "eventEnd" TIMESTAMP(3),
    "eventLocation" TEXT,
    "registrationUrl" TEXT,
    "redirectTo" TEXT,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "uniqueViewCount" INTEGER NOT NULL DEFAULT 0,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "lastViewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Media" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "key" TEXT,
    "mime" TEXT NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "alt" TEXT,
    "title" TEXT,
    "filename" TEXT,
    "originalMime" TEXT,
    "size" INTEGER,
    "caption" TEXT,
    "description" TEXT,
    "uploadedById" TEXT,
    "folderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),

    CONSTRAINT "Media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaFolder" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "parentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaFolder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaVariant" (
    "mediaId" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "format" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaVariant_pkey" PRIMARY KEY ("mediaId","variant","version")
);

-- CreateTable
CREATE TABLE "MediaVariantLease" (
    "mediaId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MediaVariantLease_pkey" PRIMARY KEY ("mediaId")
);

-- CreateTable
CREATE TABLE "MediaVariantAttemptFile" (
    "key" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaVariantAttemptFile_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Taxonomy" (
    "id" TEXT NOT NULL,
    "type" "TaxonomyType" NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Taxonomy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PageOnTaxonomy" (
    "pageId" TEXT NOT NULL,
    "taxonomyId" TEXT NOT NULL,

    CONSTRAINT "PageOnTaxonomy_pkey" PRIMARY KEY ("pageId","taxonomyId")
);

-- CreateTable
CREATE TABLE "PageMedia" (
    "pageId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PageMedia_pkey" PRIMARY KEY ("pageId","mediaId")
);

-- CreateTable
CREATE TABLE "PageRevision" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "authorId" TEXT,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "excerpt" TEXT,
    "content" TEXT NOT NULL,
    "pageDocument" TEXT,
    "workingVersion" INTEGER NOT NULL DEFAULT 0,
    "layout" "PageLayout" NOT NULL,
    "status" "PublishStatus" NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "editorialLabel" "EditorialLabel",
    "homepageComposition" JSONB,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PageRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NPContentFence" (
    "pageId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "NPContentFence_pkey" PRIMARY KEY ("pageId")
);

-- CreateTable
CREATE TABLE "NPWorkingRevision" (
    "id" UUID NOT NULL,
    "pageId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "sourceVersion" INTEGER NOT NULL,
    "requestId" UUID NOT NULL,
    "requestHash" CHAR(64) NOT NULL,
    "aggregate" JSONB NOT NULL,

    CONSTRAINT "NPWorkingRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NPWorkingMedia" (
    "revisionId" UUID NOT NULL,
    "targetId" TEXT NOT NULL,

    CONSTRAINT "NPWorkingMedia_pkey" PRIMARY KEY ("revisionId","targetId")
);

-- CreateTable
CREATE TABLE "NPWorkingTaxonomy" (
    "revisionId" UUID NOT NULL,
    "targetId" TEXT NOT NULL,

    CONSTRAINT "NPWorkingTaxonomy_pkey" PRIMARY KEY ("revisionId","targetId")
);

-- CreateTable
CREATE TABLE "NPWorkingPage" (
    "revisionId" UUID NOT NULL,
    "targetId" TEXT NOT NULL,

    CONSTRAINT "NPWorkingPage_pkey" PRIMARY KEY ("revisionId","targetId")
);

-- CreateTable
CREATE TABLE "NavigationMenu" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "NavigationMenu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NavigationAssignment" (
    "location" "NavigationLocation" NOT NULL,
    "menuId" TEXT NOT NULL,

    CONSTRAINT "NavigationAssignment_pkey" PRIMARY KEY ("location")
);

-- CreateTable
CREATE TABLE "NavigationItem" (
    "menuId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "parentId" TEXT,
    "position" INTEGER NOT NULL,
    "kind" "NavigationItemKind" NOT NULL,
    "value" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "newTab" BOOLEAN NOT NULL DEFAULT false,
    "visible" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "NavigationItem_pkey" PRIMARY KEY ("menuId","id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "Account"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE INDEX "Verification_identifier_idx" ON "Verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "OAuthProvider_provider_key" ON "OAuthProvider"("provider");

-- CreateIndex
CREATE UNIQUE INDEX "Page_slug_key" ON "Page"("slug");

-- CreateIndex
CREATE INDEX "Page_parentId_siblingOrder_id_idx" ON "Page"("parentId", "siblingOrder", "id");

-- CreateIndex
CREATE INDEX "Media_folderId_createdAt_id_idx" ON "Media"("folderId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "MediaFolder_parentId_name_id_idx" ON "MediaFolder"("parentId", "name", "id");

-- CreateIndex
CREATE UNIQUE INDEX "MediaVariant_key_key" ON "MediaVariant"("key");

-- CreateIndex
CREATE UNIQUE INDEX "MediaVariantLease_token_key" ON "MediaVariantLease"("token");

-- CreateIndex
CREATE INDEX "MediaVariantAttemptFile_mediaId_token_idx" ON "MediaVariantAttemptFile"("mediaId", "token");

-- CreateIndex
CREATE UNIQUE INDEX "Taxonomy_slug_key" ON "Taxonomy"("slug");

-- CreateIndex
CREATE INDEX "PageRevision_pageId_createdAt_idx" ON "PageRevision"("pageId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "NPWorkingRevision_pageId_version_key" ON "NPWorkingRevision"("pageId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "NPWorkingRevision_pageId_requestId_key" ON "NPWorkingRevision"("pageId", "requestId");

-- CreateIndex
CREATE INDEX "NPWorkingMedia_targetId_idx" ON "NPWorkingMedia"("targetId");

-- CreateIndex
CREATE INDEX "NPWorkingTaxonomy_targetId_idx" ON "NPWorkingTaxonomy"("targetId");

-- CreateIndex
CREATE INDEX "NPWorkingPage_targetId_idx" ON "NPWorkingPage"("targetId");

-- CreateIndex
CREATE INDEX "NavigationAssignment_menuId_idx" ON "NavigationAssignment"("menuId");

-- CreateIndex
CREATE INDEX "NavigationItem_menuId_parentId_position_idx" ON "NavigationItem"("menuId", "parentId", "position");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OAuthProvider" ADD CONSTRAINT "OAuthProvider_settingsId_fkey" FOREIGN KEY ("settingsId") REFERENCES "SiteSettings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Page" ADD CONSTRAINT "Page_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "Media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Page" ADD CONSTRAINT "Page_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Page" ADD CONSTRAINT "Page_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Page"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Page" ADD CONSTRAINT "Page_listingTaxonomyId_fkey" FOREIGN KEY ("listingTaxonomyId") REFERENCES "Taxonomy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Media" ADD CONSTRAINT "Media_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Media" ADD CONSTRAINT "Media_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "MediaFolder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaFolder" ADD CONSTRAINT "MediaFolder_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "MediaFolder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaVariant" ADD CONSTRAINT "MediaVariant_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "Media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageOnTaxonomy" ADD CONSTRAINT "PageOnTaxonomy_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageOnTaxonomy" ADD CONSTRAINT "PageOnTaxonomy_taxonomyId_fkey" FOREIGN KEY ("taxonomyId") REFERENCES "Taxonomy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageMedia" ADD CONSTRAINT "PageMedia_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageMedia" ADD CONSTRAINT "PageMedia_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "Media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageRevision" ADD CONSTRAINT "PageRevision_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PageRevision" ADD CONSTRAINT "PageRevision_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NPWorkingRevision" ADD CONSTRAINT "NPWorkingRevision_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "Page"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "NPWorkingMedia" ADD CONSTRAINT "NPWorkingMedia_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "NPWorkingRevision"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "NPWorkingMedia" ADD CONSTRAINT "NPWorkingMedia_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "Media"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "NPWorkingTaxonomy" ADD CONSTRAINT "NPWorkingTaxonomy_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "NPWorkingRevision"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "NPWorkingTaxonomy" ADD CONSTRAINT "NPWorkingTaxonomy_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "Taxonomy"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "NPWorkingPage" ADD CONSTRAINT "NPWorkingPage_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "NPWorkingRevision"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "NPWorkingPage" ADD CONSTRAINT "NPWorkingPage_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "Page"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "NavigationAssignment" ADD CONSTRAINT "NavigationAssignment_menuId_fkey" FOREIGN KEY ("menuId") REFERENCES "NavigationMenu"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NavigationItem" ADD CONSTRAINT "NavigationItem_menuId_fkey" FOREIGN KEY ("menuId") REFERENCES "NavigationMenu"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NavigationItem" ADD CONSTRAINT "NavigationItem_menuId_parentId_fkey" FOREIGN KEY ("menuId", "parentId") REFERENCES "NavigationItem"("menuId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Invariants that Prisma cannot express in the schema.
ALTER TABLE "SiteSettings" ADD CONSTRAINT "SiteSettings_singleton_check" CHECK ("id" = 'default');
ALTER TABLE "SiteSettings" ADD CONSTRAINT "SiteSettings_postsPerPage_range_check" CHECK ("postsPerPage" BETWEEN 1 AND 50);
ALTER TABLE "NavigationItem" ADD CONSTRAINT "NavigationItem_check" CHECK ("parentId" IS DISTINCT FROM "id");
ALTER TABLE "NavigationItem" ADD CONSTRAINT "NavigationItem_position_check" CHECK ("position" >= 0);
ALTER TABLE "Page" ADD CONSTRAINT "Page_hierarchy_shape_check" CHECK ("siblingOrder" >= 0 AND ("parentId" IS NULL OR ("parentId" <> "id" AND "type" = 'PAGE' AND "layout" <> 'HOME')));
-- The Homepage is a singleton: at most one PAGE uses the HOME layout.
CREATE UNIQUE INDEX "Page_homepage_singleton_key" ON "Page" ("type", "layout") WHERE "type" = 'PAGE' AND "layout" = 'HOME';
-- A folder name is unique within its parent; root folders share the empty parent key.
CREATE UNIQUE INDEX "MediaFolder_parent_name_unique" ON "MediaFolder" (COALESCE("parentId", ''), "name");
ALTER TABLE "NPContentFence" ADD CONSTRAINT "NPContentFence_version_check" CHECK ("version" >= 0);
ALTER TABLE "NPWorkingRevision" ADD CONSTRAINT "NPWorkingRevision_check" CHECK ("version" > 0 AND "sourceVersion" >= 0);

-- Private working aggregates: writer fences, private history and publication authority.
CREATE FUNCTION public.fence_private_working_source() RETURNS trigger
LANGUAGE plpgsql AS $body$
DECLARE targets text[]; target text;
BEGIN
  IF TG_TABLE_NAME = 'Page' THEN
    IF TG_OP = 'INSERT' THEN
      INSERT INTO "NPContentFence" ("pageId") VALUES (NEW.id);
      RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' THEN
      IF NEW.id <> OLD.id THEN
        RAISE EXCEPTION USING ERRCODE = 'P5504', MESSAGE = 'CONTENT_IDENTITY_IMMUTABLE';
      END IF;
      IF (to_jsonb(NEW) - ARRAY['viewCount','uniqueViewCount','likeCount','lastViewedAt','updatedAt']) =
         (to_jsonb(OLD) - ARRAY['viewCount','uniqueViewCount','likeCount','lastViewedAt','updatedAt']) THEN
        RETURN NEW;
      END IF;
    END IF;
    targets := ARRAY[OLD.id];
  ELSE
    IF TG_OP = 'INSERT' THEN targets := ARRAY[NEW."pageId"];
    ELSIF TG_OP = 'DELETE' THEN targets := ARRAY[OLD."pageId"];
    ELSE targets := ARRAY[OLD."pageId", NEW."pageId"];
    END IF;
  END IF;
  FOR target IN SELECT DISTINCT unnest(targets) ORDER BY 1 LOOP
    PERFORM 1 FROM "NPContentFence" WHERE "pageId" = target FOR UPDATE NOWAIT;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE = 'P5504', MESSAGE = 'CONTENT_FENCE_UNAVAILABLE';
    END IF;
    UPDATE "NPContentFence" SET version = version + 1 WHERE "pageId" = target;
  END LOOP;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$body$;

CREATE FUNCTION public.reject_private_history_mutation() RETURNS trigger
LANGUAGE plpgsql AS $body$
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'P5505', MESSAGE = 'PRIVATE_HISTORY_IMMUTABLE';
END
$body$;

CREATE FUNCTION public.protect_private_taxonomy_type() RETURNS trigger
LANGUAGE plpgsql AS $body$
DECLARE target text;
BEGIN
  IF NEW.type <> OLD.type THEN
    IF EXISTS (SELECT 1 FROM "NPWorkingTaxonomy" WHERE "targetId" = OLD.id) THEN
      RAISE EXCEPTION USING ERRCODE = 'P5505', MESSAGE = 'PRIVATE_REFERENCE_TYPE_RETAINED';
    END IF;
    -- Classification participates in captured tag/category relationships even
    -- when a private patch removes that target, so fence all linked sources.
    FOR target IN SELECT "pageId" FROM "PageOnTaxonomy" WHERE "taxonomyId" = OLD.id ORDER BY "pageId" LOOP
      PERFORM 1 FROM "NPContentFence" WHERE "pageId" = target FOR UPDATE NOWAIT;
      UPDATE "NPContentFence" SET version = version + 1 WHERE "pageId" = target;
    END LOOP;
  END IF;
  RETURN NEW;
END
$body$;

CREATE FUNCTION public.np_lock_publication_actor(actor_id text)
RETURNS TABLE(name text)
LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog
AS $body$
  SELECT r.name FROM public."User" u
  JOIN public."Role" r ON r.id = u."roleId"
  WHERE u.id = actor_id FOR SHARE OF u, r NOWAIT
$body$;

-- Private working writes fence the page. Every source write, including foreign-key
-- cascades and direct SQL, must take the page's NPContentFence row without waiting.
CREATE TRIGGER private_source_insert AFTER INSERT ON "Page"
FOR EACH ROW EXECUTE FUNCTION public.fence_private_working_source();
ALTER TABLE "Page" ENABLE ALWAYS TRIGGER private_source_insert;

CREATE TRIGGER private_source_mutation BEFORE UPDATE OR DELETE ON "Page"
FOR EACH ROW EXECUTE FUNCTION public.fence_private_working_source();
ALTER TABLE "Page" ENABLE ALWAYS TRIGGER private_source_mutation;

CREATE TRIGGER private_source_mutation BEFORE INSERT OR UPDATE OR DELETE ON "PageRevision"
FOR EACH ROW EXECUTE FUNCTION public.fence_private_working_source();
ALTER TABLE "PageRevision" ENABLE ALWAYS TRIGGER private_source_mutation;

CREATE TRIGGER private_source_mutation BEFORE INSERT OR UPDATE OR DELETE ON "PageOnTaxonomy"
FOR EACH ROW EXECUTE FUNCTION public.fence_private_working_source();
ALTER TABLE "PageOnTaxonomy" ENABLE ALWAYS TRIGGER private_source_mutation;

CREATE TRIGGER private_source_mutation BEFORE INSERT OR UPDATE OR DELETE ON "PageMedia"
FOR EACH ROW EXECUTE FUNCTION public.fence_private_working_source();
ALTER TABLE "PageMedia" ENABLE ALWAYS TRIGGER private_source_mutation;

-- TRUNCATE cannot participate in row fencing, so it is rejected rather than bypassing the protocol.
CREATE TRIGGER private_source_no_truncate BEFORE TRUNCATE ON "Page"
FOR EACH STATEMENT EXECUTE FUNCTION public.reject_private_history_mutation();
ALTER TABLE "Page" ENABLE ALWAYS TRIGGER private_source_no_truncate;

CREATE TRIGGER private_source_no_truncate BEFORE TRUNCATE ON "PageRevision"
FOR EACH STATEMENT EXECUTE FUNCTION public.reject_private_history_mutation();
ALTER TABLE "PageRevision" ENABLE ALWAYS TRIGGER private_source_no_truncate;

CREATE TRIGGER private_source_no_truncate BEFORE TRUNCATE ON "PageOnTaxonomy"
FOR EACH STATEMENT EXECUTE FUNCTION public.reject_private_history_mutation();
ALTER TABLE "PageOnTaxonomy" ENABLE ALWAYS TRIGGER private_source_no_truncate;

CREATE TRIGGER private_source_no_truncate BEFORE TRUNCATE ON "PageMedia"
FOR EACH STATEMENT EXECUTE FUNCTION public.reject_private_history_mutation();
ALTER TABLE "PageMedia" ENABLE ALWAYS TRIGGER private_source_no_truncate;

-- Taxonomy type changes are fenced for every linked source page and retained private references.
CREATE TRIGGER private_taxonomy_type BEFORE UPDATE OF type ON "Taxonomy"
FOR EACH ROW EXECUTE FUNCTION public.protect_private_taxonomy_type();
ALTER TABLE "Taxonomy" ENABLE ALWAYS TRIGGER private_taxonomy_type;

-- Private history is append-only for the application role.
CREATE TRIGGER private_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON "NPWorkingRevision"
FOR EACH STATEMENT EXECUTE FUNCTION public.reject_private_history_mutation();
ALTER TABLE "NPWorkingRevision" ENABLE ALWAYS TRIGGER private_history_immutable;

CREATE TRIGGER private_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON "NPWorkingMedia"
FOR EACH STATEMENT EXECUTE FUNCTION public.reject_private_history_mutation();
ALTER TABLE "NPWorkingMedia" ENABLE ALWAYS TRIGGER private_history_immutable;

CREATE TRIGGER private_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON "NPWorkingTaxonomy"
FOR EACH STATEMENT EXECUTE FUNCTION public.reject_private_history_mutation();
ALTER TABLE "NPWorkingTaxonomy" ENABLE ALWAYS TRIGGER private_history_immutable;

CREATE TRIGGER private_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON "NPWorkingPage"
FOR EACH STATEMENT EXECUTE FUNCTION public.reject_private_history_mutation();
ALTER TABLE "NPWorkingPage" ENABLE ALWAYS TRIGGER private_history_immutable;

-- Fence tombstones outlive deleted pages, so they are never deleted or truncated.
CREATE TRIGGER private_fence_retained BEFORE DELETE OR TRUNCATE ON "NPContentFence"
FOR EACH STATEMENT EXECUTE FUNCTION public.reject_private_history_mutation();
ALTER TABLE "NPContentFence" ENABLE ALWAYS TRIGGER private_fence_retained;

REVOKE ALL ON FUNCTION public.np_lock_publication_actor(text) FROM PUBLIC;

-- Default navigation: the header holds only the Homepage, and the footer starts empty. The Posts listing is an optional page type that installation does not create, so no link to it is seeded.
INSERT INTO "NavigationMenu" ("id", "name") VALUES ('initial-header', 'Header'), ('initial-footer', 'Footer');
INSERT INTO "NavigationAssignment" VALUES ('header', 'initial-header'), ('footer', 'initial-footer');
INSERT INTO "NavigationItem" ("menuId", "id", "position", "kind", "value", "label")
VALUES ('initial-header', 'home', 0, 'internal', '/', '');

-- Runtime grants for the development API role. Skipped when that role is absent, so a
-- fresh installation does not depend on it. Other runtime roles are provisioned separately.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nextpress_dev_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "MediaFolder" TO nextpress_dev_api;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "MediaVariant", "MediaVariantLease" TO nextpress_dev_api;
    GRANT SELECT, INSERT ON TABLE "MediaVariantAttemptFile" TO nextpress_dev_api;
    GRANT UPDATE ("title") ON TABLE "Media" TO nextpress_dev_api;
    GRANT UPDATE ("folderId") ON TABLE "Media" TO nextpress_dev_api;
    GRANT SELECT ("targetId") ON TABLE "NPWorkingMedia" TO nextpress_dev_api;
    GRANT SELECT ("aggregate") ON TABLE "NPWorkingRevision" TO nextpress_dev_api;
  END IF;
END
$$;
