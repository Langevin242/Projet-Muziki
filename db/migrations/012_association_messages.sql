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

ALTER TABLE association_messages
  ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'inter_modules';

CREATE TABLE IF NOT EXISTS association_message_reads (
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  message_id UUID NOT NULL REFERENCES association_messages(id) ON DELETE CASCADE,
  reader_id UUID NOT NULL,
  read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (association_id, message_id, reader_id)
);

CREATE INDEX IF NOT EXISTS association_message_reads_reader_idx
  ON association_message_reads (association_id, reader_id);
