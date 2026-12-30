-- CreateTable
CREATE TABLE "AiChatSession" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "userUid" TEXT,
    "userEmail" TEXT,
    "messagesJson" JSONB NOT NULL,
    "draftJson" JSONB NOT NULL,
    "manualFieldsJson" JSONB NOT NULL,
    "activeStep" TEXT NOT NULL DEFAULT 'issue',
    "skippedStepsJson" JSONB NOT NULL,
    "questionCount" INTEGER NOT NULL DEFAULT 0,
    "draftReady" BOOLEAN NOT NULL DEFAULT false,
    "policyJson" JSONB,
    "confidence" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiChatSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AiChatSession_userEmail_idx" ON "AiChatSession"("userEmail");

-- CreateIndex
CREATE INDEX "AiChatSession_updatedAt_idx" ON "AiChatSession"("updatedAt");
