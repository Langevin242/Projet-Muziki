ALTER TABLE association_bank_links
  DROP CONSTRAINT IF EXISTS association_bank_links_status_check;

ALTER TABLE association_bank_links
  DROP COLUMN IF EXISTS challenge_id;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'association_bank_links'
      AND column_name = 'linked_at'
  ) THEN
    ALTER TABLE association_bank_links RENAME COLUMN linked_at TO configured_at;
  END IF;
END $$;

UPDATE association_bank_links
SET status = CASE
  WHEN status IN ('reliee', 'en_attente_2fa', 'active') THEN 'active'
  ELSE 'inactive'
END,
configured_at = COALESCE(configured_at, updated_at);

ALTER TABLE association_bank_links
  ADD CONSTRAINT association_bank_links_status_check
  CHECK (status IN ('inactive', 'active'));

CREATE TABLE IF NOT EXISTS association_bank_statement_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  booked_at DATE NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  amount NUMERIC(14, 2) NOT NULL,
  currency CHAR(3) NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  source_name TEXT NOT NULL DEFAULT '',
  fingerprint CHAR(64) NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (association_id, fingerprint)
);

CREATE INDEX IF NOT EXISTS association_bank_statement_lines_assoc_date_idx
  ON association_bank_statement_lines (association_id, booked_at DESC, imported_at DESC);
