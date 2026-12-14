CREATE OR REPLACE FUNCTION public.sync_association_currency_to_bank_accounts()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $sync_association_currency$
DECLARE
  association_currency TEXT;
BEGIN
  association_currency := UPPER(BTRIM(COALESCE(NEW.settings->>'currency', '')));
  IF association_currency ~ '^[A-Z]{3}$' THEN
    UPDATE public.association_bank_accounts
    SET currency = association_currency,
        updated_at = NOW()
    WHERE association_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$sync_association_currency$;

DROP TRIGGER IF EXISTS associations_sync_currency_to_bank_accounts
  ON public.associations;
CREATE TRIGGER associations_sync_currency_to_bank_accounts
AFTER UPDATE OF settings ON public.associations
FOR EACH ROW
EXECUTE FUNCTION public.sync_association_currency_to_bank_accounts();
