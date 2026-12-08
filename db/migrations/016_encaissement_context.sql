ALTER TABLE contributions
  ADD COLUMN IF NOT EXISTS encaissement_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_context TEXT,
  ADD COLUMN IF NOT EXISTS payment_context_detail TEXT,
  ADD COLUMN IF NOT EXISTS contribution_year INTEGER;

UPDATE contributions
SET encaissement_at = COALESCE(encaissement_at, paid_at),
    payment_context = COALESCE(payment_context, 'Cotisation mensuelle'),
    contribution_year = COALESCE(contribution_year, EXTRACT(YEAR FROM paid_at)::INTEGER);

ALTER TABLE contributions
  ALTER COLUMN encaissement_at SET DEFAULT NOW(),
  ALTER COLUMN encaissement_at SET NOT NULL,
  ALTER COLUMN payment_context SET DEFAULT 'Cotisation mensuelle',
  ALTER COLUMN payment_context SET NOT NULL,
  ALTER COLUMN contribution_year SET NOT NULL;

DO $encaissement_context$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.contributions'::regclass
      AND conname = 'contributions_payment_context_check'
  ) THEN
    ALTER TABLE contributions
      ADD CONSTRAINT contributions_payment_context_check
      CHECK (payment_context IN (
        'Cotisation mensuelle',
        'Cotisation exceptionnelle',
        'Caisse d''activité / Événement',
        'Remboursement prêt / dette',
        'Adhésion / Droit d''entrée',
        'Autre (préciser)'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.contributions'::regclass
      AND conname = 'contributions_payment_context_detail_check'
  ) THEN
    ALTER TABLE contributions
      ADD CONSTRAINT contributions_payment_context_detail_check
      CHECK (
        payment_context <> 'Autre (préciser)'
        OR NULLIF(BTRIM(payment_context_detail), '') IS NOT NULL
      );
  END IF;
END
$encaissement_context$;

CREATE INDEX IF NOT EXISTS contributions_encaissement_idx
  ON contributions (association_id, encaissement_at DESC);
