-- Purely additive migration: persistent Officer AI Assistant chat sessions scoped to officerUid.
-- Zero DROP / TRUNCATE / ALTER statements; existing tables and rows remain untouched.
CREATE TABLE IF NOT EXISTS "OfficerChatSession" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "officerUid" TEXT NOT NULL,
    "activeCaseId" TEXT,
    "messagesJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfficerChatSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "OfficerChatSession_officerUid_updatedAt_idx"
  ON "OfficerChatSession" ("officerUid", "updatedAt");

CREATE INDEX IF NOT EXISTS "OfficerChatSession_activeCaseId_idx"
  ON "OfficerChatSession" ("activeCaseId");
