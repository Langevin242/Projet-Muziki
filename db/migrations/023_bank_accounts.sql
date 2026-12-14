CREATE TABLE IF NOT EXISTS public.association_bank_accounts (
  association_id UUID NOT NULL REFERENCES public.associations(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL CHECK (account_code IN ('compte_courant', 'compte_epargne')),
  label TEXT NOT NULL,
  currency CHAR(3) NOT NULL,
  opening_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (association_id, account_code)
);

INSERT INTO public.association_bank_accounts
  (association_id, account_code, label, currency)
SELECT a.id, account.code, account.label,
       CASE
         WHEN COALESCE(a.settings->>'currency', '') ~ '^[A-Z]{3}$'
           THEN a.settings->>'currency'
         ELSE 'EUR'
       END
FROM public.associations a
CROSS JOIN (
  VALUES
    ('compte_courant', 'Compte courant / chèque'),
    ('compte_epargne', 'Compte épargne')
) AS account(code, label)
ON CONFLICT (association_id, account_code) DO NOTHING;

CREATE OR REPLACE FUNCTION public.create_default_bank_accounts()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $create_default_bank_accounts$
DECLARE
  association_currency CHAR(3);
BEGIN
  association_currency := CASE
    WHEN COALESCE(NEW.settings->>'currency', '') ~ '^[A-Z]{3}$'
      THEN NEW.settings->>'currency'
    ELSE 'EUR'
  END;
  INSERT INTO public.association_bank_accounts
    (association_id, account_code, label, currency)
  VALUES
    (NEW.id, 'compte_courant', 'Compte courant / chèque', association_currency),
    (NEW.id, 'compte_epargne', 'Compte épargne', association_currency)
  ON CONFLICT (association_id, account_code) DO NOTHING;
  RETURN NEW;
END
$create_default_bank_accounts$;

DROP TRIGGER IF EXISTS associations_create_bank_accounts
  ON public.associations;
CREATE TRIGGER associations_create_bank_accounts
AFTER INSERT ON public.associations
FOR EACH ROW
EXECUTE FUNCTION public.create_default_bank_accounts();

ALTER TABLE public.contributions
  ADD COLUMN IF NOT EXISTS bank_account_code TEXT NOT NULL DEFAULT 'compte_courant';

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS bank_account_code TEXT NOT NULL DEFAULT 'compte_courant';

UPDATE public.contributions
SET bank_account_code = 'compte_courant'
WHERE bank_account_code IS NULL
   OR bank_account_code NOT IN ('compte_courant', 'compte_epargne');

UPDATE public.transactions
SET bank_account_code = 'compte_courant'
WHERE bank_account_code IS NULL
   OR bank_account_code NOT IN ('compte_courant', 'compte_epargne');

DO $bank_account_constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.contributions'::regclass
      AND conname = 'contributions_bank_account_code_check'
  ) THEN
    ALTER TABLE public.contributions
      ADD CONSTRAINT contributions_bank_account_code_check
      CHECK (bank_account_code IN ('compte_courant', 'compte_epargne'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.transactions'::regclass
      AND conname = 'transactions_bank_account_code_check'
  ) THEN
    ALTER TABLE public.transactions
      ADD CONSTRAINT transactions_bank_account_code_check
      CHECK (bank_account_code IN ('compte_courant', 'compte_epargne'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.contributions'::regclass
      AND conname = 'contributions_bank_account_fk'
  ) THEN
    ALTER TABLE public.contributions
      ADD CONSTRAINT contributions_bank_account_fk
      FOREIGN KEY (association_id, bank_account_code)
      REFERENCES public.association_bank_accounts (association_id, account_code);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.transactions'::regclass
      AND conname = 'transactions_bank_account_fk'
  ) THEN
    ALTER TABLE public.transactions
      ADD CONSTRAINT transactions_bank_account_fk
      FOREIGN KEY (association_id, bank_account_code)
      REFERENCES public.association_bank_accounts (association_id, account_code);
  END IF;
END
$bank_account_constraints$;

CREATE TABLE IF NOT EXISTS public.internal_bank_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES public.associations(id) ON DELETE CASCADE,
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
  FOREIGN KEY (association_id, from_account_code)
    REFERENCES public.association_bank_accounts (association_id, account_code),
  FOREIGN KEY (association_id, to_account_code)
    REFERENCES public.association_bank_accounts (association_id, account_code),
  FOREIGN KEY (created_by, association_id)
    REFERENCES public.users (id, association_id)
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  association_id UUID NOT NULL REFERENCES public.associations(id) ON DELETE CASCADE,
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
  FOREIGN KEY (actor_id, association_id) REFERENCES public.users (id, association_id)
);

DO $bank_transfer_account_constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.internal_bank_transfers'::regclass
      AND conname = 'bank_transfers_from_account_fk'
  ) THEN
    ALTER TABLE public.internal_bank_transfers
      ADD CONSTRAINT bank_transfers_from_account_fk
      FOREIGN KEY (association_id, from_account_code)
      REFERENCES public.association_bank_accounts (association_id, account_code);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.internal_bank_transfers'::regclass
      AND conname = 'bank_transfers_to_account_fk'
  ) THEN
    ALTER TABLE public.internal_bank_transfers
      ADD CONSTRAINT bank_transfers_to_account_fk
      FOREIGN KEY (association_id, to_account_code)
      REFERENCES public.association_bank_accounts (association_id, account_code);
  END IF;
END
$bank_transfer_account_constraints$;

CREATE INDEX IF NOT EXISTS bank_accounts_assoc_idx
  ON public.association_bank_accounts (association_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS bank_transfers_assoc_created_idx
  ON public.internal_bank_transfers (association_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_assoc_created_idx
  ON public.audit_logs (association_id, created_at DESC);
CREATE INDEX IF NOT EXISTS contributions_bank_account_idx
  ON public.contributions (association_id, bank_account_code, settlement_status);
CREATE INDEX IF NOT EXISTS transactions_bank_account_idx
  ON public.transactions (association_id, bank_account_code, occurred_at DESC);
