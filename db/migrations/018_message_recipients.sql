CREATE TABLE IF NOT EXISTS office_role_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  member_id UUID NOT NULL,
  role_code TEXT NOT NULL CHECK (role_code IN ('president', 'tresorier', 'secretaire')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by_user_id UUID,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  FOREIGN KEY (member_id, association_id) REFERENCES members (id, association_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS office_role_assignments_active_unique_idx
  ON office_role_assignments (association_id, role_code)
  WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS office_role_assignments_member_idx
  ON office_role_assignments (association_id, member_id)
  WHERE is_active = TRUE;
