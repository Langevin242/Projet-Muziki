ALTER TABLE users
  ADD COLUMN IF NOT EXISTS login_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS users_login_id_ci_idx
  ON users (LOWER(login_id))
  WHERE login_id IS NOT NULL;
