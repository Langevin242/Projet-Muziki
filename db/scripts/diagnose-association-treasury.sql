\set ON_ERROR_STOP on

\if :{?association_id}
\else
  \echo 'Erreur: fournissez -v association_id=<UUID_ASSOCIATION>'
  \quit
\endif

SELECT
  a.id AS association_id,
  a.name AS association_name,
  (SELECT COUNT(*) FROM members WHERE association_id = a.id) AS members,
  (SELECT COUNT(*) FROM contributions WHERE association_id = a.id) AS contributions,
  (SELECT COUNT(*) FROM transactions WHERE association_id = a.id) AS transactions,
  (SELECT COUNT(*) FROM treasury_corrections WHERE association_id = a.id) AS corrections,
  (SELECT COALESCE(SUM(
     CASE WHEN kind IN ('expense', 'loan') THEN -amount ELSE amount END
   ), 0) FROM transactions WHERE association_id = a.id) AS transactions_balance,
  (SELECT COALESCE(SUM(amount), 0)
   FROM contributions
   WHERE association_id = a.id AND settlement_status <> 'rejected') AS contributions_balance,
  (SELECT COALESCE(SUM(amount), 0)
   FROM contributions
   WHERE association_id = a.id
     AND payment_location = 'cash'
     AND settlement_status = 'available') AS caisse_especes,
  (SELECT COALESCE(SUM(amount), 0)
   FROM contributions
   WHERE association_id = a.id
     AND payment_location = 'cheque'
     AND settlement_status = 'pending') AS cheques_en_portefeuille,
  (SELECT COALESCE(SUM(adjustment_amount), 0)
   FROM treasury_corrections WHERE association_id = a.id) AS corrections_balance
FROM associations a
WHERE a.id = :'association_id'::uuid;

\echo '--- Transactions composant le solde ---'
SELECT id, kind, category, description, currency, amount,
       CASE WHEN kind IN ('expense', 'loan') THEN -amount ELSE amount END AS signed_amount,
       occurred_at, created_at
FROM transactions
WHERE association_id = :'association_id'::uuid
ORDER BY occurred_at, created_at;

\echo '--- Cotisations composant le solde ---'
SELECT c.id, c.member_id, c.amount, c.currency, c.paid_at, c.payment_method,
       c.encaissement_at, c.payment_context, c.payment_context_detail,
       c.contribution_year,
       c.payment_location, c.settlement_status, c.receipt_reference,
       c.cheque_number, c.bank_name, c.cheque_holder, c.cheque_date,
       c.deposited_at, c.rejected_at, c.rejection_reason,
       CONCAT_WS(' ', m.first_name, m.last_name) AS member_name
FROM contributions c
LEFT JOIN members m
  ON m.id = c.member_id AND m.association_id = c.association_id
WHERE c.association_id = :'association_id'::uuid
ORDER BY c.paid_at, c.id;

\echo '--- Rectifications composant le solde ---'
SELECT id, member_id, contribution_id, target_type, member_name, category,
       before_amount, adjustment_amount, after_amount, reason,
       corrected_by_name, corrected_by_role, created_at
FROM treasury_corrections
WHERE association_id = :'association_id'::uuid
ORDER BY created_at, id;
