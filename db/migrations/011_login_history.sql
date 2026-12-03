CREATE TABLE IF NOT EXISTS login_events (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  association_id UUID REFERENCES associations(id) ON DELETE SET NULL,
  login_identifier TEXT NOT NULL,
  role TEXT,
  success BOOLEAN NOT NULL,
  failure_reason TEXT,
  ip_address TEXT,
  ip_masked TEXT,
  user_agent TEXT,
  device_summary TEXT,
  location_label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS login_events_created_idx ON login_events (created_at DESC);
CREATE INDEX IF NOT EXISTS login_events_user_idx ON login_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS login_events_assoc_idx ON login_events (association_id, created_at DESC);