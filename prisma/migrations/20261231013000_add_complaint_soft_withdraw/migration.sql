-- Additive migration: soft-withdraw timestamp on Complaint so non-pending or incident-linked
-- complaints transition to status = 'Withdrawn' while preserving policy decisions and audit rows.
ALTER TABLE "Complaint"
  ADD COLUMN IF NOT EXISTS "withdrawnAt" TIMESTAMP(3);
