CREATE TABLE IF NOT EXISTS association_bank_links (
  association_id UUID PRIMARY KEY REFERENCES associations(id) ON DELETE CASCADE,
  bank_name TEXT NOT NULL,
  reference_masked TEXT NOT NULL,
  currency CHAR(3) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('non_liee', 'en_attente_2fa', 'reliee')),
  challenge_id TEXT,
  linked_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS association_bank_links_status_idx
  ON association_bank_links (status, updated_at DESC);
