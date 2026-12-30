-- 1. Record plain-text human-review reason directly on ComplaintPolicyState
ALTER TABLE "ComplaintPolicyState"
    ADD COLUMN "reviewReason" TEXT;

-- 2. Store complaint embeddings in a separate 1:1 table (Complaint table stays untouched)
CREATE TABLE "ComplaintEmbedding" (
    "complaintId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "dimensions" INTEGER NOT NULL DEFAULT 768,
    "embedding" vector(768) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComplaintEmbedding_pkey" PRIMARY KEY ("complaintId"),
    CONSTRAINT "ComplaintEmbedding_dimensions_chk" CHECK ("dimensions" = 768)
);

-- 3. Top 5 similar historical cases per complaint
CREATE TABLE "ComplaintSimilarCase" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "historyGrievanceId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "cosineDistance" DOUBLE PRECISION NOT NULL,
    "similarityScore" DOUBLE PRECISION NOT NULL,
    "masked" BOOLEAN NOT NULL DEFAULT false,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComplaintSimilarCase_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ComplaintSimilarCase_rank_chk" CHECK ("rank" >= 1 AND "rank" <= 20)
);

-- 4. Possible duplicate suggestions among open complaints (suggest only, never merge)
CREATE TABLE "DuplicateSuggestion" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "candidateComplaintId" TEXT NOT NULL,
    "similarityScore" DOUBLE PRECISION NOT NULL,
    "cosineDistance" DOUBLE PRECISION NOT NULL,
    "areaKey" TEXT NOT NULL,
    "timeWindowDays" INTEGER NOT NULL,
    "daysApart" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUGGESTED',
    "model" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DuplicateSuggestion_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DuplicateSuggestion_not_self_chk" CHECK ("complaintId" <> "candidateComplaintId"),
    CONSTRAINT "DuplicateSuggestion_status_chk" CHECK ("status" IN ('SUGGESTED', 'CONFIRMED', 'DISMISSED')),
    CONSTRAINT "DuplicateSuggestion_window_positive_chk" CHECK ("timeWindowDays" > 0)
);

-- 5. Append-only AI_SYSTEM audit log (no citizen PII, no secrets)
CREATE TABLE "AiAuditLog" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT,
    "actor" TEXT NOT NULL DEFAULT 'AI_SYSTEM',
    "action" TEXT NOT NULL,
    "model" TEXT,
    "confidence" DOUBLE PRECISION,
    "reasoning" TEXT NOT NULL,
    "policyVersion" TEXT,
    "traceId" TEXT NOT NULL,
    "metadataJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiAuditLog_pkey" PRIMARY KEY ("id")
);

-- Indexes & Uniques
CREATE INDEX "ComplaintEmbedding_model_idx" ON "ComplaintEmbedding"("model");

CREATE UNIQUE INDEX "ComplaintSimilarCase_complaintId_rank_key"
    ON "ComplaintSimilarCase"("complaintId", "rank");
CREATE INDEX "ComplaintSimilarCase_complaintId_idx" ON "ComplaintSimilarCase"("complaintId");
CREATE INDEX "ComplaintSimilarCase_historyGrievanceId_idx" ON "ComplaintSimilarCase"("historyGrievanceId");

CREATE UNIQUE INDEX "DuplicateSuggestion_complaintId_candidateComplaintId_key"
    ON "DuplicateSuggestion"("complaintId", "candidateComplaintId");
CREATE INDEX "DuplicateSuggestion_complaintId_idx" ON "DuplicateSuggestion"("complaintId");
CREATE INDEX "DuplicateSuggestion_candidateComplaintId_idx" ON "DuplicateSuggestion"("candidateComplaintId");
CREATE INDEX "DuplicateSuggestion_status_idx" ON "DuplicateSuggestion"("status");

CREATE INDEX "AiAuditLog_complaintId_createdAt_idx" ON "AiAuditLog"("complaintId", "createdAt");
CREATE INDEX "AiAuditLog_traceId_idx" ON "AiAuditLog"("traceId");
CREATE INDEX "AiAuditLog_actor_action_idx" ON "AiAuditLog"("actor", "action");

-- Foreign Keys
ALTER TABLE "ComplaintEmbedding"
    ADD CONSTRAINT "ComplaintEmbedding_complaintId_fkey"
    FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ComplaintSimilarCase"
    ADD CONSTRAINT "ComplaintSimilarCase_complaintId_fkey"
    FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ComplaintSimilarCase"
    ADD CONSTRAINT "ComplaintSimilarCase_historyGrievanceId_fkey"
    FOREIGN KEY ("historyGrievanceId") REFERENCES "GrievanceHistory"("grievanceId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DuplicateSuggestion"
    ADD CONSTRAINT "DuplicateSuggestion_complaintId_fkey"
    FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DuplicateSuggestion"
    ADD CONSTRAINT "DuplicateSuggestion_candidateComplaintId_fkey"
    FOREIGN KEY ("candidateComplaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AiAuditLog"
    ADD CONSTRAINT "AiAuditLog_complaintId_fkey"
    FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE SET NULL ON UPDATE CASCADE;
