CREATE TABLE IF NOT EXISTS member_reminder_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL,
  author_id UUID,
  reason_code TEXT NOT NULL,
  body TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (recipient_id, association_id) REFERENCES members (id, association_id)
);

CREATE INDEX IF NOT EXISTS member_reminder_events_assoc_recipient_idx
  ON member_reminder_events (association_id, recipient_id, sent_at DESC);
