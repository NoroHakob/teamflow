-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "imageKey" TEXT;

-- CreateTable
CREATE TABLE "UploadedImage" (
    "key" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadedImage_pkey" PRIMARY KEY ("key")
);
