-- Phase 3 additive migration: performance indexes, pgvector HNSW indexes, and append-only audit triggers.
-- Purely additive (zero DROP / TRUNCATE / ALTER COLUMN statements). Existing rows remain completely untouched.
--
-- IMPORTANT NOTE FOR REVIEW:
-- `AiAuditLog` has an FK `complaintId -> Complaint(id) ON DELETE SET NULL`. Once `trg_aiauditlog_append_only`
-- is active, PostgreSQL blocks ALL UPDATE/DELETE on `AiAuditLog`, including FK `SET NULL` updates triggered by
-- hard-deleting a Complaint that already has audit logs. Application code in `complaintService.ts` already
-- guards hard-delete so complaints with audit logs are soft-withdrawn (`status = 'Withdrawn'`) instead.

-- 1. Operational B-tree indexes
CREATE INDEX IF NOT EXISTS "Complaint_submittedByUid_idx"
  ON "Complaint" ("submittedByUid");

CREATE INDEX IF NOT EXISTS "Complaint_workflowStatus_idx"
  ON "Complaint" ("workflowStatus");

CREATE INDEX IF NOT EXISTS "AiChatSession_userUid_updatedAt_idx"
  ON "AiChatSession" ("userUid", "updatedAt");

-- 2. pgvector HNSW cosine-distance indexes (accelerates RAG & duplicate lookup)
CREATE INDEX IF NOT EXISTS "GrievanceHistory_embedding_hnsw_idx"
  ON "GrievanceHistory" USING hnsw ("embedding" vector_cosine_ops);

CREATE INDEX IF NOT EXISTS "ComplaintEmbedding_embedding_hnsw_idx"
  ON "ComplaintEmbedding" USING hnsw ("embedding" vector_cosine_ops);

-- 3. Append-only immutability triggers blocking UPDATE and DELETE on audit logs
CREATE OR REPLACE FUNCTION nextciv_block_audit_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only: % is forbidden', TG_TABLE_NAME, TG_OP
    USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_aiauditlog_append_only'
  ) THEN
    CREATE TRIGGER trg_aiauditlog_append_only
      BEFORE UPDATE OR DELETE ON "AiAuditLog"
      FOR EACH ROW EXECUTE FUNCTION nextciv_block_audit_mutation();
  END IF;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_policyactivationlog_append_only'
  ) THEN
    CREATE TRIGGER trg_policyactivationlog_append_only
      BEFORE UPDATE OR DELETE ON "PolicyActivationLog"
      FOR EACH ROW EXECUTE FUNCTION nextciv_block_audit_mutation();
  END IF;
END;
$$;
