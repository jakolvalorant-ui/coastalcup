-- Normalize existing account emails and enforce case-insensitive uniqueness.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM users
    GROUP BY lower(btrim(email))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Resolve duplicate user emails (ignoring case and surrounding spaces) before applying this migration';
  END IF;
END
$$;

UPDATE users
SET email = lower(btrim(email))
WHERE email <> lower(btrim(email));

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_case_insensitive ON users (lower(email));
