CREATE TABLE "MediaFolder" (
  "id" TEXT NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "parentId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MediaFolder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "MediaFolder_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "MediaFolder"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "MediaFolder_parent_name_unique" ON "MediaFolder" (COALESCE("parentId", ''), "name");
CREATE INDEX "MediaFolder_parentId_name_id_idx" ON "MediaFolder"("parentId", "name", "id");

ALTER TABLE "Media" ADD COLUMN "folderId" TEXT;
CREATE INDEX "Media_folderId_createdAt_id_idx" ON "Media"("folderId", "createdAt", "id");
ALTER TABLE "Media" ADD CONSTRAINT "Media_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "MediaFolder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
