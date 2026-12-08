-- Keep the composite key available for association-scoped member foreign keys.
-- This is an idempotent Neon/PostgreSQL-safe migration and creates no data.
DO $members_composite_key$
BEGIN
  IF to_regclass('public.members') IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM pg_attribute
       WHERE attrelid = 'public.members'::regclass
         AND attname = 'id'
         AND NOT attisdropped
         AND attnum > 0
     )
     AND EXISTS (
       SELECT 1
       FROM pg_attribute
       WHERE attrelid = 'public.members'::regclass
         AND attname = 'association_id'
         AND NOT attisdropped
         AND attnum > 0
     )
  THEN
    CREATE UNIQUE INDEX IF NOT EXISTS members_id_association_unique_idx
      ON public.members (id, association_id);
  END IF;
END
$members_composite_key$;
