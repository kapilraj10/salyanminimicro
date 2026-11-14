-- CreateEnum
CREATE TYPE "ImagePlacement" AS ENUM ('HERO', 'GALLERY', 'VEHICLE', 'OTHER');

-- CreateTable
CREATE TABLE "SiteImage" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "caption" TEXT,
    "placement" "ImagePlacement" NOT NULL DEFAULT 'GALLERY',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "mediaId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SiteImage_mediaId_key" ON "SiteImage"("mediaId");

-- CreateIndex
CREATE INDEX "SiteImage_placement_isActive_sortOrder_idx" ON "SiteImage"("placement", "isActive", "sortOrder");
