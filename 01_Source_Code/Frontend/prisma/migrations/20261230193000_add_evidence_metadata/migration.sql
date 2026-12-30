-- AlterTable
ALTER TABLE "ComplaintEvidence"
  ADD COLUMN IF NOT EXISTS "mimeType" TEXT,
  ADD COLUMN IF NOT EXISTS "previewDataUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "metadataJson" JSONB;
