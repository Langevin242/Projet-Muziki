ALTER TABLE members
  ADD COLUMN IF NOT EXISTS member_login TEXT,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS members_active_assoc_idx
  ON members (association_id, archived_at, last_name, first_name);
CREATE INDEX IF NOT EXISTS association_messages_private_thread_idx
  ON association_messages (association_id, channel, recipient_id, author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS association_messages_author_idx
  ON association_messages (association_id, author_id, channel, created_at DESC);
