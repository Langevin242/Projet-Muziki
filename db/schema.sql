DO $$ BEGIN
  CREATE TYPE subscription_status AS ENUM (
    'trialing',
    'active',
    'grace_period',
    'read_only',
    'canceled'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS associations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  stripe_customer_id TEXT UNIQUE,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS association_bank_accounts (
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL CHECK (account_code IN ('compte_courant', 'compte_epargne')),
  label TEXT NOT NULL,
  currency CHAR(3) NOT NULL,
  opening_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (association_id, account_code)
);

CREATE OR REPLACE FUNCTION sync_association_currency_to_bank_accounts()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $sync_association_currency$
DECLARE
  association_currency TEXT;
BEGIN
  association_currency := UPPER(BTRIM(COALESCE(NEW.settings->>'currency', '')));
  IF association_currency ~ '^[A-Z]{3}$' THEN
    UPDATE association_bank_accounts
    SET currency = association_currency,
        updated_at = NOW()
    WHERE association_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$sync_association_currency$;

DROP TRIGGER IF EXISTS associations_sync_currency_to_bank_accounts ON associations;
CREATE TRIGGER associations_sync_currency_to_bank_accounts
AFTER UPDATE OF settings ON associations
FOR EACH ROW
EXECUTE FUNCTION sync_association_currency_to_bank_accounts();

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  login_id TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (association_id, email),
  UNIQUE (id, association_id)
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  checkout_session_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  stripe_customer_id TEXT,
  status subscription_status NOT NULL DEFAULT 'trialing',
  stripe_status TEXT,
  trial_ends_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  current_period_end TIMESTAMPTZ,
  grace_ends_at TIMESTAMPTZ,
  canceled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stripe_events (
  event_id TEXT PRIMARY KEY,
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, association_id)
);

CREATE TABLE IF NOT EXISTS contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  member_id UUID,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  currency CHAR(3) NOT NULL,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payment_method TEXT,
  reference TEXT,
  bank_account_code TEXT NOT NULL DEFAULT 'compte_courant'
    CHECK (bank_account_code IN ('compte_courant', 'compte_epargne')),
  FOREIGN KEY (member_id, association_id) REFERENCES members (id, association_id),
  CONSTRAINT contributions_bank_account_fk FOREIGN KEY (association_id, bank_account_code)
    REFERENCES association_bank_accounts (association_id, account_code)
);

CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  member_id UUID,
  kind TEXT NOT NULL CHECK (kind IN ('loan', 'expense', 'income', 'repayment')),
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  currency CHAR(3) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  bank_account_code TEXT NOT NULL DEFAULT 'compte_courant'
    CHECK (bank_account_code IN ('compte_courant', 'compte_epargne')),
  FOREIGN KEY (member_id, association_id) REFERENCES members (id, association_id),
  CONSTRAINT transactions_bank_account_fk FOREIGN KEY (association_id, bank_account_code)
    REFERENCES association_bank_accounts (association_id, account_code)
);

CREATE TABLE IF NOT EXISTS internal_bank_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  from_account_code TEXT NOT NULL,
  to_account_code TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(btrim(reason)) >= 10),
  created_by UUID,
  created_by_name TEXT NOT NULL,
  created_by_role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (from_account_code IN ('compte_courant', 'compte_epargne')),
  CHECK (to_account_code IN ('compte_courant', 'compte_epargne')),
  CHECK (from_account_code <> to_account_code),
  CONSTRAINT bank_transfers_from_account_fk FOREIGN KEY (association_id, from_account_code)
    REFERENCES association_bank_accounts (association_id, account_code),
  CONSTRAINT bank_transfers_to_account_fk FOREIGN KEY (association_id, to_account_code)
    REFERENCES association_bank_accounts (association_id, account_code),
  FOREIGN KEY (created_by, association_id) REFERENCES users (id, association_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  account_code TEXT,
  actor_id UUID,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  before_amount NUMERIC(14, 2),
  after_amount NUMERIC(14, 2),
  currency CHAR(3) NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(btrim(reason)) >= 10),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (actor_id, association_id) REFERENCES users (id, association_id)
);

CREATE TABLE IF NOT EXISTS minutes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES associations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  meeting_at TIMESTAMPTZ,
  content TEXT NOT NULL DEFAULT '',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (created_by, association_id) REFERENCES users (id, association_id)
);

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

CREATE INDEX IF NOT EXISTS users_association_idx ON users (association_id);
CREATE UNIQUE INDEX IF NOT EXISTS users_login_id_ci_idx ON users (LOWER(login_id));
CREATE INDEX IF NOT EXISTS subscriptions_association_idx ON subscriptions (association_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS stripe_events_association_idx ON stripe_events (association_id, processed_at DESC);
CREATE INDEX IF NOT EXISTS members_association_idx ON public.members (last_name, first_name);
CREATE INDEX IF NOT EXISTS contributions_association_idx ON contributions (association_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS transactions_association_idx ON transactions (association_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS minutes_association_idx ON minutes (association_id, meeting_at DESC);
CREATE INDEX IF NOT EXISTS member_reminder_events_assoc_recipient_idx
  ON member_reminder_events (association_id, recipient_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_assoc_created_idx
  ON audit_logs (association_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bank_transfers_assoc_created_idx
  ON internal_bank_transfers (association_id, created_at DESC);
