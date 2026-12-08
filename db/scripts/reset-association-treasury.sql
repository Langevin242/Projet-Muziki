\set ON_ERROR_STOP on

\if :{?association_id}
\else
  \echo 'Erreur: fournissez -v association_id=<UUID_ASSOCIATION>'
  \quit
\endif

BEGIN;

CREATE TEMP TABLE reset_target (
  association_id UUID PRIMARY KEY
) ON COMMIT DROP;

INSERT INTO reset_target (association_id)
VALUES (:'association_id'::uuid);

DO $reset$
DECLARE
  target_id UUID;
BEGIN
  SELECT association_id INTO target_id FROM reset_target;
  PERFORM id FROM associations WHERE id = target_id FOR UPDATE;
  IF target_id IS NULL OR NOT FOUND THEN
    RAISE EXCEPTION 'Association introuvable: %', target_id;
  END IF;
END
$reset$;

SELECT
  rt.association_id,
  (SELECT COUNT(*) FROM members WHERE association_id = rt.association_id) AS members,
  (SELECT COUNT(*) FROM contributions WHERE association_id = rt.association_id) AS contributions,
  (SELECT COUNT(*) FROM transactions WHERE association_id = rt.association_id) AS transactions,
  (SELECT COUNT(*) FROM treasury_corrections WHERE association_id = rt.association_id) AS corrections,
  (SELECT COALESCE(SUM(CASE WHEN kind IN ('expense', 'loan') THEN -amount ELSE amount END), 0)
   FROM transactions WHERE association_id = rt.association_id) AS transactions_balance,
  (SELECT COALESCE(SUM(amount), 0)
   FROM contributions WHERE association_id = rt.association_id) AS contributions_balance,
  (SELECT COALESCE(SUM(adjustment_amount), 0)
   FROM treasury_corrections WHERE association_id = rt.association_id) AS corrections_balance,
  (SELECT COALESCE(SUM(amount), 0)
   FROM (
     SELECT CASE WHEN kind IN ('expense', 'loan') THEN -amount ELSE amount END AS amount
     FROM transactions WHERE association_id = rt.association_id
     UNION ALL
     SELECT amount FROM contributions WHERE association_id = rt.association_id
     UNION ALL
     SELECT adjustment_amount FROM treasury_corrections WHERE association_id = rt.association_id
   ) balances) AS current_balance
FROM reset_target rt;

DELETE FROM treasury_corrections tc
USING reset_target rt
WHERE tc.association_id = rt.association_id;

DELETE FROM transactions t
USING reset_target rt
WHERE t.association_id = rt.association_id;

DELETE FROM contributions c
USING reset_target rt
WHERE c.association_id = rt.association_id;

DELETE FROM association_message_reads mr
USING association_messages am, reset_target rt
WHERE mr.message_id = am.id
  AND am.association_id = rt.association_id
  AND (
    am.body LIKE 'Rectification du solde membre — %'
    OR am.body LIKE 'Rectification d''une entrée financière — %'
  );

DELETE FROM association_messages am
USING reset_target rt
WHERE am.association_id = rt.association_id
  AND (
    am.body LIKE 'Rectification du solde membre — %'
    OR am.body LIKE 'Rectification d''une entrée financière — %'
  );

DELETE FROM members m
USING reset_target rt
WHERE m.association_id = rt.association_id;

SELECT
  rt.association_id,
  (SELECT COUNT(*) FROM members WHERE association_id = rt.association_id) AS members,
  (SELECT COUNT(*) FROM contributions WHERE association_id = rt.association_id) AS contributions,
  (SELECT COUNT(*) FROM transactions WHERE association_id = rt.association_id) AS transactions,
  (SELECT COUNT(*) FROM treasury_corrections WHERE association_id = rt.association_id) AS corrections,
  0::numeric(14, 2) AS remaining_balance
FROM reset_target rt;

COMMIT;
