-- Enable pgvector extension for future 768-dimension grievance retrieval embeddings
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateTable
CREATE TABLE "PolicyVersion" (
    "version" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'VALIDATED',
    "sourceDir" TEXT NOT NULL,
    "checksumSha256" TEXT,
    "departmentCount" INTEGER NOT NULL,
    "categoryCount" INTEGER NOT NULL,
    "localRuleCount" INTEGER NOT NULL DEFAULT 0,
    "fieldCount" INTEGER NOT NULL DEFAULT 0,
    "hasLocalRules" BOOLEAN NOT NULL DEFAULT false,
    "hasFields" BOOLEAN NOT NULL DEFAULT false,
    "hasEvidenceMode" BOOLEAN NOT NULL DEFAULT false,
    "hasEscalationHours" BOOLEAN NOT NULL DEFAULT false,
    "loadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activatedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PolicyVersion_pkey" PRIMARY KEY ("version")
);

-- CreateTable
CREATE TABLE "PolicyDepartment" (
    "policyVersion" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "departmentName" TEXT NOT NULL,
    "serviceScope" TEXT NOT NULL,
    "jurisdictionType" TEXT NOT NULL,
    "jurisdictionMapping" TEXT NOT NULL,
    "contactEmailDemo" TEXT NOT NULL,
    "contactChannel" TEXT NOT NULL,
    "mockWebhookId" TEXT NOT NULL,
    "isRealContact" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT NOT NULL,

    CONSTRAINT "PolicyDepartment_pkey" PRIMARY KEY ("policyVersion","departmentId")
);

-- CreateTable
CREATE TABLE "PolicyField" (
    "policyVersion" TEXT NOT NULL,
    "fieldId" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "constraint" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "PolicyField_pkey" PRIMARY KEY ("policyVersion","fieldId")
);

-- CreateTable
CREATE TABLE "PolicyCategory" (
    "policyVersion" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subcategory" TEXT NOT NULL,
    "responsibleDepartmentId" TEXT NOT NULL,
    "responsibleDepartment" TEXT NOT NULL,
    "defaultAssignee" TEXT NOT NULL,
    "slaDays" INTEGER NOT NULL,
    "sensitive" BOOLEAN NOT NULL,
    "identityHiding" BOOLEAN NOT NULL,
    "defaultPriority" TEXT NOT NULL,
    "autoResolutionAllowed" BOOLEAN NOT NULL,
    "policyNote" TEXT NOT NULL,
    "requiredFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "evidenceMode" TEXT,
    "escalationHours" TEXT,
    "supervisorEscalationHours" INTEGER NOT NULL DEFAULT 24,
    "seniorEscalationHours" INTEGER NOT NULL DEFAULT 12,

    CONSTRAINT "PolicyCategory_pkey" PRIMARY KEY ("policyVersion","categoryId")
);

-- CreateTable
CREATE TABLE "PolicyLocalRule" (
    "policyVersion" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "taluka" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "slaDays" INTEGER NOT NULL,
    "requireReview" BOOLEAN NOT NULL,

    CONSTRAINT "PolicyLocalRule_pkey" PRIMARY KEY ("policyVersion","categoryId","taluka")
);

-- CreateTable
CREATE TABLE "PolicyActivationLog" (
    "id" TEXT NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "previousActiveVersion" TEXT,
    "actor" TEXT NOT NULL DEFAULT 'CLI_LOADER',
    "summary" TEXT NOT NULL,
    "errorFile" TEXT,
    "errorRow" INTEGER,
    "errorField" TEXT,
    "errorReason" TEXT,
    "countsJson" JSONB,
    "checksumSha256" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PolicyActivationLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrievanceHistory" (
    "grievanceId" TEXT NOT NULL,
    "complaintText" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subcategory" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "broadLocationTaluka" TEXT NOT NULL,
    "broadLocationLocality" TEXT NOT NULL,
    "submissionDate" DATE NOT NULL,
    "resolutionDate" DATE,
    "status" TEXT NOT NULL,
    "resolutionText" TEXT,
    "citizenFeedback" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "slaDays" INTEGER NOT NULL,
    "sensitive" BOOLEAN NOT NULL,
    "identityHiding" BOOLEAN NOT NULL,
    "resolutionActor" TEXT NOT NULL,
    "aiAutoClosed" BOOLEAN NOT NULL,
    "dataOrigin" TEXT NOT NULL,
    "embedding" vector(768),
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GrievanceHistory_pkey" PRIMARY KEY ("grievanceId")
);

-- CreateTable
CREATE TABLE "ComplaintPolicyState" (
    "complaintId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "taluka" TEXT NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "departmentName" TEXT NOT NULL,
    "assignee" TEXT NOT NULL,
    "slaDays" INTEGER NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "needsHumanReview" BOOLEAN NOT NULL,
    "sensitive" BOOLEAN NOT NULL DEFAULT false,
    "identityHiding" BOOLEAN NOT NULL DEFAULT false,
    "autoResolutionAllowed" BOOLEAN NOT NULL DEFAULT false,
    "escalationLevel" INTEGER NOT NULL DEFAULT 0,
    "supervisorEscalationHours" INTEGER NOT NULL DEFAULT 24,
    "seniorEscalationHours" INTEGER NOT NULL DEFAULT 12,
    "evidenceMode" TEXT,
    "requiredFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "answersJson" JSONB,
    "missingOrInvalidFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "originalSubmittedAt" TIMESTAMP(3) NOT NULL,
    "requiresHumanIntervention" BOOLEAN NOT NULL DEFAULT false,
    "lastEvaluatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComplaintPolicyState_pkey" PRIMARY KEY ("complaintId")
);

-- CreateTable
CREATE TABLE "ComplaintPolicyDecision" (
    "id" TEXT NOT NULL,
    "complaintId" TEXT NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "previousPolicyVersion" TEXT,
    "triggerEvent" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "departmentName" TEXT NOT NULL,
    "assignee" TEXT NOT NULL,
    "slaDays" INTEGER NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "previousDueAt" TIMESTAMP(3),
    "needsHumanReview" BOOLEAN NOT NULL,
    "sensitive" BOOLEAN NOT NULL,
    "identityHiding" BOOLEAN NOT NULL,
    "autoResolutionAllowed" BOOLEAN NOT NULL,
    "escalationLevel" INTEGER NOT NULL DEFAULT 0,
    "previousEscalationLevel" INTEGER,
    "supervisorEscalationHours" INTEGER NOT NULL DEFAULT 24,
    "seniorEscalationHours" INTEGER NOT NULL DEFAULT 12,
    "evidenceMode" TEXT,
    "requiredFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "missingOrInvalidFields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComplaintPolicyDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PolicyVersion_isActive_idx" ON "PolicyVersion"("isActive");

-- CreateIndex
CREATE INDEX "PolicyDepartment_departmentId_idx" ON "PolicyDepartment"("departmentId");

-- CreateIndex
CREATE INDEX "PolicyCategory_policyVersion_responsibleDepartmentId_idx" ON "PolicyCategory"("policyVersion", "responsibleDepartmentId");

-- CreateIndex
CREATE INDEX "PolicyLocalRule_policyVersion_taluka_idx" ON "PolicyLocalRule"("policyVersion", "taluka");

-- CreateIndex
CREATE INDEX "PolicyActivationLog_policyVersion_createdAt_idx" ON "PolicyActivationLog"("policyVersion", "createdAt");

-- CreateIndex
CREATE INDEX "PolicyActivationLog_eventType_createdAt_idx" ON "PolicyActivationLog"("eventType", "createdAt");

-- CreateIndex
CREATE INDEX "GrievanceHistory_categoryId_idx" ON "GrievanceHistory"("categoryId");

-- CreateIndex
CREATE INDEX "GrievanceHistory_departmentId_idx" ON "GrievanceHistory"("departmentId");

-- CreateIndex
CREATE INDEX "GrievanceHistory_broadLocationTaluka_idx" ON "GrievanceHistory"("broadLocationTaluka");

-- CreateIndex
CREATE INDEX "GrievanceHistory_status_idx" ON "GrievanceHistory"("status");

-- CreateIndex
CREATE INDEX "GrievanceHistory_sensitive_idx" ON "GrievanceHistory"("sensitive");

-- CreateIndex
CREATE INDEX "GrievanceHistory_submissionDate_idx" ON "GrievanceHistory"("submissionDate");

-- CreateIndex
CREATE INDEX "ComplaintPolicyState_policyVersion_idx" ON "ComplaintPolicyState"("policyVersion");

-- CreateIndex
CREATE INDEX "ComplaintPolicyState_categoryId_taluka_idx" ON "ComplaintPolicyState"("categoryId", "taluka");

-- CreateIndex
CREATE INDEX "ComplaintPolicyState_departmentId_idx" ON "ComplaintPolicyState"("departmentId");

-- CreateIndex
CREATE INDEX "ComplaintPolicyState_dueAt_idx" ON "ComplaintPolicyState"("dueAt");

-- CreateIndex
CREATE INDEX "ComplaintPolicyState_needsHumanReview_idx" ON "ComplaintPolicyState"("needsHumanReview");

-- CreateIndex
CREATE INDEX "ComplaintPolicyState_escalationLevel_idx" ON "ComplaintPolicyState"("escalationLevel");

-- CreateIndex
CREATE INDEX "ComplaintPolicyDecision_complaintId_createdAt_idx" ON "ComplaintPolicyDecision"("complaintId", "createdAt");

-- CreateIndex
CREATE INDEX "ComplaintPolicyDecision_policyVersion_idx" ON "ComplaintPolicyDecision"("policyVersion");

-- CreateIndex
CREATE INDEX "ComplaintPolicyDecision_triggerEvent_idx" ON "ComplaintPolicyDecision"("triggerEvent");

-- AddForeignKey
ALTER TABLE "PolicyDepartment" ADD CONSTRAINT "PolicyDepartment_policyVersion_fkey" FOREIGN KEY ("policyVersion") REFERENCES "PolicyVersion"("version") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyField" ADD CONSTRAINT "PolicyField_policyVersion_fkey" FOREIGN KEY ("policyVersion") REFERENCES "PolicyVersion"("version") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyCategory" ADD CONSTRAINT "PolicyCategory_policyVersion_fkey" FOREIGN KEY ("policyVersion") REFERENCES "PolicyVersion"("version") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyCategory" ADD CONSTRAINT "PolicyCategory_policyVersion_responsibleDepartmentId_fkey" FOREIGN KEY ("policyVersion", "responsibleDepartmentId") REFERENCES "PolicyDepartment"("policyVersion", "departmentId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyLocalRule" ADD CONSTRAINT "PolicyLocalRule_policyVersion_fkey" FOREIGN KEY ("policyVersion") REFERENCES "PolicyVersion"("version") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyLocalRule" ADD CONSTRAINT "PolicyLocalRule_policyVersion_categoryId_fkey" FOREIGN KEY ("policyVersion", "categoryId") REFERENCES "PolicyCategory"("policyVersion", "categoryId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyLocalRule" ADD CONSTRAINT "PolicyLocalRule_policyVersion_departmentId_fkey" FOREIGN KEY ("policyVersion", "departmentId") REFERENCES "PolicyDepartment"("policyVersion", "departmentId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintPolicyState" ADD CONSTRAINT "ComplaintPolicyState_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintPolicyState" ADD CONSTRAINT "ComplaintPolicyState_policyVersion_fkey" FOREIGN KEY ("policyVersion") REFERENCES "PolicyVersion"("version") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintPolicyDecision" ADD CONSTRAINT "ComplaintPolicyDecision_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintPolicyDecision" ADD CONSTRAINT "ComplaintPolicyDecision_policyVersion_fkey" FOREIGN KEY ("policyVersion") REFERENCES "PolicyVersion"("version") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Guarantee at most one active policy version at any time
CREATE UNIQUE INDEX "PolicyVersion_single_active_idx"
    ON "PolicyVersion" ("isActive")
    WHERE "isActive" = true;

-- Enforce positive SLA deadlines and block auto-resolution on protected categories
ALTER TABLE "PolicyCategory"
    ADD CONSTRAINT "PolicyCategory_slaDays_positive_chk" CHECK ("slaDays" > 0),
    ADD CONSTRAINT "PolicyCategory_no_unsafe_auto_close_chk"
        CHECK (NOT (("sensitive" OR "identityHiding") AND "autoResolutionAllowed")),
    ADD CONSTRAINT "PolicyCategory_escalation_hours_positive_chk"
        CHECK ("supervisorEscalationHours" > 0 AND "seniorEscalationHours" > 0);

ALTER TABLE "PolicyLocalRule"
    ADD CONSTRAINT "PolicyLocalRule_slaDays_positive_chk" CHECK ("slaDays" > 0);

ALTER TABLE "GrievanceHistory"
    ADD CONSTRAINT "GrievanceHistory_slaDays_positive_chk" CHECK ("slaDays" > 0);

ALTER TABLE "ComplaintPolicyState"
    ADD CONSTRAINT "ComplaintPolicyState_slaDays_positive_chk" CHECK ("slaDays" > 0),
    ADD CONSTRAINT "ComplaintPolicyState_escalation_nonneg_chk" CHECK ("escalationLevel" >= 0);

ALTER TABLE "ComplaintPolicyDecision"
    ADD CONSTRAINT "ComplaintPolicyDecision_slaDays_positive_chk" CHECK ("slaDays" > 0),
    ADD CONSTRAINT "ComplaintPolicyDecision_escalation_nonneg_chk" CHECK ("escalationLevel" >= 0);
