CREATE TABLE "MediaVariantLease" (
    "mediaId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MediaVariantLease_pkey" PRIMARY KEY ("mediaId")
);

CREATE UNIQUE INDEX "MediaVariantLease_token_key" ON "MediaVariantLease"("token");

CREATE TABLE "MediaVariantAttemptFile" (
    "key" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MediaVariantAttemptFile_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "MediaVariantAttemptFile_mediaId_token_idx" ON "MediaVariantAttemptFile"("mediaId", "token");
