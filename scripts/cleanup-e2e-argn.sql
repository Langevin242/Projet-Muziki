BEGIN;

DELETE FROM associations
WHERE name LIKE 'Association des Ressortissants de Guinée à Nantes - ARGN (Test E2E)%'
   OR name LIKE 'Association Isolation E2E%';

DELETE FROM associations a
WHERE EXISTS (
  SELECT 1
  FROM users u
  WHERE u.association_id = a.id
    AND (
      lower(u.email) LIKE 'president..argn.%@muziki-test.fr'
      OR lower(u.email) LIKE 'president.argn.%@muziki-test.fr'
      OR lower(u.email) LIKE 'isolation..argn.%@muziki-test.fr'
      OR lower(u.email) LIKE 'isolation.argn.%@muziki-test.fr'
      OR lower(u.email) LIKE 'e2e-probe-%@muziki-test.fr'
    )
);

COMMIT;
