ALTER TABLE contributions
  ADD COLUMN IF NOT EXISTS payment_location TEXT NOT NULL DEFAULT 'bank',
  ADD COLUMN IF NOT EXISTS settlement_status TEXT NOT NULL DEFAULT 'available',
  ADD COLUMN IF NOT EXISTS cheque_number TEXT,
  ADD COLUMN IF NOT EXISTS bank_name TEXT,
  ADD COLUMN IF NOT EXISTS cheque_holder TEXT,
  ADD COLUMN IF NOT EXISTS cheque_date DATE,
  ADD COLUMN IF NOT EXISTS receipt_reference TEXT,
  ADD COLUMN IF NOT EXISTS deposited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

UPDATE contributions
SET payment_location = CASE
      WHEN LOWER(COALESCE(payment_method, '')) LIKE '%mode:cheque%' THEN 'cheque'
      WHEN LOWER(COALESCE(payment_method, '')) LIKE '%mode:especes%'
        OR LOWER(COALESCE(payment_method, '')) LIKE '%mode:espèces%' THEN 'cash'
      ELSE 'bank'
    END,
    settlement_status = CASE
      WHEN LOWER(COALESCE(payment_method, '')) LIKE '%mode:cheque%' THEN 'pending'
      ELSE 'available'
    END
WHERE payment_location = 'bank'
  AND settlement_status = 'available'
  AND LOWER(COALESCE(payment_method, '')) LIKE '%mode:%';

DO $cash_cheques$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.contributions'::regclass
      AND conname = 'contributions_payment_location_check'
  ) THEN
    ALTER TABLE contributions
      ADD CONSTRAINT contributions_payment_location_check
      CHECK (payment_location IN ('bank', 'cash', 'cheque'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.contributions'::regclass
      AND conname = 'contributions_settlement_status_check'
  ) THEN
    ALTER TABLE contributions
      ADD CONSTRAINT contributions_settlement_status_check
      CHECK (settlement_status IN ('available', 'pending', 'deposited', 'rejected'));
  END IF;
END
$cash_cheques$;

CREATE INDEX IF NOT EXISTS contributions_settlement_idx
  ON contributions (association_id, payment_location, settlement_status, paid_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS contributions_receipt_reference_unique_idx
  ON contributions (association_id, receipt_reference)
  WHERE receipt_reference IS NOT NULL;
