CREATE TABLE IF NOT EXISTS association_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  author_id UUID,
  author_name TEXT NOT NULL DEFAULT '',
  author_role TEXT NOT NULL DEFAULT 'member',
  recipient_type TEXT NOT NULL DEFAULT 'common',
  recipient_id UUID,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS association_messages_assoc_created_idx
  ON association_messages (association_id, created_at DESC);
