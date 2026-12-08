ALTER TABLE association_messages
  ADD COLUMN IF NOT EXISTS recipient_role TEXT;

CREATE TABLE IF NOT EXISTS treasury_corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  member_id UUID NOT NULL,
  contribution_id UUID REFERENCES contributions(id) ON DELETE RESTRICT,
  target_type TEXT NOT NULL CHECK (target_type IN ('member_balance', 'financial_entry')),
  member_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'mensuelle',
  currency CHAR(3) NOT NULL,
  before_amount NUMERIC(14, 2) NOT NULL CHECK (before_amount >= 0),
  adjustment_amount NUMERIC(14, 2) NOT NULL CHECK (adjustment_amount <> 0),
  after_amount NUMERIC(14, 2) NOT NULL CHECK (after_amount >= 0),
  reason TEXT NOT NULL,
  corrected_by UUID,
  corrected_by_name TEXT NOT NULL,
  corrected_by_role TEXT NOT NULL DEFAULT 'tresorier',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (member_id, association_id) REFERENCES members (id, association_id),
  FOREIGN KEY (corrected_by, association_id) REFERENCES users (id, association_id)
);

CREATE INDEX IF NOT EXISTS treasury_corrections_assoc_created_idx
  ON treasury_corrections (association_id, created_at DESC);
CREATE INDEX IF NOT EXISTS treasury_corrections_member_idx
  ON treasury_corrections (association_id, member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS association_messages_recipient_role_idx
  ON association_messages (association_id, recipient_role, created_at DESC);
