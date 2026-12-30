-- Additive migration: CitizenNotification (persisted citizen updates) and SimulatedNotificationLog (Email/WhatsApp/Webhook outbox).
-- Zero DROP, zero ALTER of existing tables, indexes, constraints, or vector columns.

CREATE TABLE IF NOT EXISTS "CitizenNotification" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "recipientEmail" TEXT,
    "recipientUid" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CitizenNotification_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CitizenNotification_type_check" CHECK ("type" IN ('SUBMITTED', 'ASSIGNED', 'LINKED_TO_INCIDENT', 'STATUS_UPDATED', 'ESCALATED'))
);

CREATE INDEX IF NOT EXISTS "CitizenNotification_recipientUid_createdAt_idx" ON "CitizenNotification"("recipientUid", "createdAt");
CREATE INDEX IF NOT EXISTS "CitizenNotification_recipientEmail_createdAt_idx" ON "CitizenNotification"("recipientEmail", "createdAt");
CREATE INDEX IF NOT EXISTS "CitizenNotification_complaintId_createdAt_idx" ON "CitizenNotification"("complaintId", "createdAt");

ALTER TABLE "CitizenNotification"
    ADD CONSTRAINT "CitizenNotification_complaintId_fkey"
    FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "SimulatedNotificationLog" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "recipientMasked" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',
    "subject" TEXT,
    "bodyPreview" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SIMULATED_SENT',
    "externalUrl" TEXT,
    "traceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimulatedNotificationLog_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SimulatedNotificationLog_channel_check" CHECK ("channel" IN ('EMAIL', 'WHATSAPP', 'WEBHOOK')),
    CONSTRAINT "SimulatedNotificationLog_status_check" CHECK ("status" IN ('SIMULATED_SENT', 'LIVE_SENT', 'SKIPPED_POLICY', 'FAILED'))
);

CREATE INDEX IF NOT EXISTS "SimulatedNotificationLog_complaintId_createdAt_idx" ON "SimulatedNotificationLog"("complaintId", "createdAt");
CREATE INDEX IF NOT EXISTS "SimulatedNotificationLog_channel_status_idx" ON "SimulatedNotificationLog"("channel", "status");
CREATE INDEX IF NOT EXISTS "SimulatedNotificationLog_traceId_idx" ON "SimulatedNotificationLog"("traceId");

ALTER TABLE "SimulatedNotificationLog"
    ADD CONSTRAINT "SimulatedNotificationLog_complaintId_fkey"
    FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;
