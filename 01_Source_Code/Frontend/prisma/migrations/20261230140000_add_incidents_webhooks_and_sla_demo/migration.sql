-- 1. Persistent Incidents (links related complaints; never merges or deletes IDs)
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "categoryId" TEXT,
    "category" TEXT NOT NULL,
    "taluka" TEXT,
    "ward" TEXT,
    "areaKey" TEXT NOT NULL,
    "departmentId" TEXT,
    "departmentName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "sensitive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Incident_status_chk" CHECK ("status" IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'))
);

-- 2. Join table preserving each Complaint's own ID, status, and timeline
CREATE TABLE "IncidentComplaint" (
    "incidentId" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "linkedBy" TEXT NOT NULL DEFAULT 'OFFICER',
    "sourceSuggestionId" TEXT,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IncidentComplaint_pkey" PRIMARY KEY ("incidentId", "complaintId")
);

-- 3. Mock webhook deliveries (never performs real HTTP calls)
CREATE TABLE "MockWebhookDelivery" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "departmentName" TEXT NOT NULL,
    "mockWebhookId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'MOCK_SENT',
    "traceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MockWebhookDelivery_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MockWebhookDelivery_status_chk" CHECK ("status" IN ('MOCK_SENT', 'SKIPPED_POLICY'))
);

-- 4. Duplicate decision link & metadata (existing status CHECK untouched)
ALTER TABLE "DuplicateSuggestion"
    ADD COLUMN "incidentId" TEXT,
    ADD COLUMN "decisionNote" TEXT,
    ADD COLUMN "decidedAt" TIMESTAMP(3);

-- 5. Demo time-offset & idempotent SLA escalation tracking
ALTER TABLE "ComplaintPolicyState"
    ADD COLUMN "demoTimeOffsetHours" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "slaReminderSentAt" TIMESTAMP(3),
    ADD COLUMN "escalationTimerStartedAt" TIMESTAMP(3),
    ADD COLUMN "lastEscalationTriggerKey" TEXT;

-- Indexes & Foreign Keys
CREATE INDEX "Incident_status_idx" ON "Incident"("status");
CREATE INDEX "Incident_categoryId_areaKey_idx" ON "Incident"("categoryId", "areaKey");
CREATE INDEX "IncidentComplaint_complaintId_idx" ON "IncidentComplaint"("complaintId");
CREATE INDEX "MockWebhookDelivery_complaintId_createdAt_idx" ON "MockWebhookDelivery"("complaintId", "createdAt");
CREATE INDEX "MockWebhookDelivery_traceId_idx" ON "MockWebhookDelivery"("traceId");
CREATE INDEX "DuplicateSuggestion_incidentId_idx" ON "DuplicateSuggestion"("incidentId");

ALTER TABLE "IncidentComplaint"
    ADD CONSTRAINT "IncidentComplaint_incidentId_fkey"
    FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IncidentComplaint"
    ADD CONSTRAINT "IncidentComplaint_complaintId_fkey"
    FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MockWebhookDelivery"
    ADD CONSTRAINT "MockWebhookDelivery_complaintId_fkey"
    FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DuplicateSuggestion"
    ADD CONSTRAINT "DuplicateSuggestion_incidentId_fkey"
    FOREIGN KEY ("incidentId") REFERENCES "Incident"("id") ON DELETE SET NULL ON UPDATE CASCADE;
